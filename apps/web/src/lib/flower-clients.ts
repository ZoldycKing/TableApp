import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { createHash } from 'node:crypto'
import {
  flowerNormalizePhone,
  flowerNewId,
  parseFlowerClientRecipients,
  parseFlowerMemorableDates,
  parseFlowerReminderDismissals,
  serializeFlowerClientRecipients,
  serializeFlowerMemorableDates,
  serializeFlowerReminderDismissals,
  flowerReminderDismissalKey,
  type FlowerClientRecipient,
  type FlowerMemorableDate,
} from './flower-clients-shared'
import { flowerOrderNumber } from './flower-order-shared'
import { createRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => (
  actor.id
    ? { id: actor.id, kind: 'app_user' as const }
    : { id: 'guest', kind: 'app_user' as const }
)

function requireClients(cfg: FlowerConfig) {
  if (
    !cfg.clientsTableId
    || !cfg.clientNameFieldId
    || !cfg.clientPhoneFieldId
    || !cfg.clientNoteFieldId
    || !cfg.clientDatesFieldId
    || !cfg.clientRecipientsFieldId
    || !cfg.clientRemindersFieldId
  ) {
    throw new RowWriteError('denied', 'Клиенты не настроены')
  }
  return cfg as FlowerConfig & {
    clientsTableId: string
    clientNameFieldId: string
    clientPhoneFieldId: string
    clientNoteFieldId: string
    clientDatesFieldId: string
    clientRecipientsFieldId: string
    clientRemindersFieldId: string
  }
}

async function listClientRows(write: RowTransaction, tableId: string) {
  return write.tx.select().from(rows).where(and(eq(rows.tableId, tableId), isNull(rows.deletedAt)))
}

export async function findFlowerClientByPhone(write: RowTransaction, app: AppV2, phoneRaw: string) {
  const cfg = app.flower
  if (!cfg?.clientsTableId || !cfg.clientPhoneFieldId) return null
  const key = flowerNormalizePhone(phoneRaw)
  if (!key) return null
  const all = await listClientRows(write, cfg.clientsTableId)
  for (const row of all) {
    const data = row.data as Record<string, unknown>
    if (flowerNormalizePhone(String(data[cfg.clientPhoneFieldId] ?? '')) === key) return row
  }
  return null
}

export type FlowerClientUpsertInput = {
  name: string
  phone: string
  note?: string
  memorable?: FlowerMemorableDate | null
  recipient?: Partial<FlowerClientRecipient> | null
}

/**
 * Create or merge a client by normalized phone. Deduplicates storefront + hall sales.
 */
export async function upsertFlowerClient(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: FlowerClientUpsertInput,
) {
  const cfg = requireClients(app.flower!)
  const phoneKey = flowerNormalizePhone(input.phone)
  if (!phoneKey) return null
  const name = String(input.name || '').trim() || 'Клиент'
  const phone = String(input.phone || '').trim() || phoneKey

  const existing = await findFlowerClientByPhone(write, app, phoneKey)
  if (existing) {
    const data = existing.data as Record<string, unknown>
    const dates = parseFlowerMemorableDates(data[cfg.clientDatesFieldId])
    const recipients = parseFlowerClientRecipients(data[cfg.clientRecipientsFieldId])
    const patch: Record<string, AppV2Json> = {}
    const currentName = String(data[cfg.clientNameFieldId] ?? '').trim()
    if (name && name !== 'Клиент' && (!currentName || currentName === 'Клиент')) {
      patch[cfg.clientNameFieldId] = name
    }
    if (input.note?.trim() && !String(data[cfg.clientNoteFieldId] ?? '').trim()) {
      patch[cfg.clientNoteFieldId] = input.note.trim().slice(0, 2000)
    }
    if (input.memorable) {
      const dup = dates.some(item => (
        item.day === input.memorable!.day
        && item.month === input.memorable!.month
        && item.title.toLowerCase() === input.memorable!.title.toLowerCase()
      ))
      if (!dup) {
        dates.push(input.memorable)
        patch[cfg.clientDatesFieldId] = serializeFlowerMemorableDates(dates)
      }
    }
    if (input.recipient?.name?.trim()) {
      const recipientName = input.recipient.name.trim()
      const already = recipients.some(item => item.name.toLowerCase() === recipientName.toLowerCase())
      if (!already) {
        recipients.push({
          id: flowerNewId('rc'),
          name: recipientName,
          phone: String(input.recipient.phone || '').trim(),
          address: String(input.recipient.address || '').trim(),
        })
        patch[cfg.clientRecipientsFieldId] = serializeFlowerClientRecipients(recipients)
      }
    }
    if (Object.keys(patch).length) {
      await updateRow(write, cfg.clientsTableId, existing.id, patch, actorKind(actor), { baseVersion: existing.version })
    }
    return { id: existing.id, created: false }
  }

  const dates = input.memorable ? [input.memorable] : []
  const recipients = input.recipient?.name?.trim()
    ? [{
      id: flowerNewId('rc'),
      name: input.recipient.name.trim(),
      phone: String(input.recipient.phone || '').trim(),
      address: String(input.recipient.address || '').trim(),
    }]
    : []

  const values: Record<string, AppV2Json> = {
    [cfg.clientNameFieldId]: name.slice(0, 120),
    [cfg.clientPhoneFieldId]: phone.slice(0, 40),
    [cfg.clientNoteFieldId]: String(input.note || '').trim().slice(0, 2000),
    [cfg.clientDatesFieldId]: serializeFlowerMemorableDates(dates),
    [cfg.clientRecipientsFieldId]: serializeFlowerClientRecipients(recipients),
    [cfg.clientRemindersFieldId]: serializeFlowerReminderDismissals({}),
  }
  const auth = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.clientsTableId, values })
  if (!auth.ok) {
    // Guests placing orders may lack create grant — still allow upsert via trusted path.
    if (!actor.authenticated) {
      const preferredId = `row_${createHash('sha256').update(`flower-client:${app.id}:${phoneKey}`).digest('hex').slice(0, 22)}`
      const created = await createRow(write, cfg.clientsTableId, values, actorKind(actor), { origin: 'runtime', id: preferredId })
      return { id: created.id, created: true }
    }
    throw new RowWriteError('denied', auth.error)
  }
  const preferredId = `row_${createHash('sha256').update(`flower-client:${app.id}:${phoneKey}`).digest('hex').slice(0, 22)}`
  try {
    const created = await createRow(write, cfg.clientsTableId, values, actorKind(actor), { origin: 'runtime', id: preferredId })
    return { id: created.id, created: true }
  } catch (error) {
    if (error instanceof Error && /duplicate|unique/i.test(error.message)) {
      const again = await findFlowerClientByPhone(write, app, phoneKey)
      if (again) return { id: again.id, created: false }
    }
    throw error
  }
}

export async function dismissFlowerClientReminder(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: { clientId: string; dateId: string; year: number },
) {
  const cfg = requireClients(app.flower!)
  const [row] = await write.tx.select().from(rows).where(and(
    eq(rows.id, input.clientId),
    eq(rows.tableId, cfg.clientsTableId),
    isNull(rows.deletedAt),
  )).limit(1)
  if (!row) throw new RowWriteError('missing', 'Клиент не найден')
  const data = row.data as Record<string, unknown>
  const map = parseFlowerReminderDismissals(data[cfg.clientRemindersFieldId])
  map[flowerReminderDismissalKey(input.dateId, input.year)] = true
  await updateRow(write, cfg.clientsTableId, row.id, {
    [cfg.clientRemindersFieldId]: serializeFlowerReminderDismissals(map),
  }, actorKind(actor), { baseVersion: row.version })
}

export async function saveFlowerClientCard(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: {
    clientId?: string
    name: string
    phone: string
    note: string
    dates: FlowerMemorableDate[]
    recipients: FlowerClientRecipient[]
  },
) {
  const cfg = requireClients(app.flower!)
  const name = input.name.trim()
  const phone = input.phone.trim()
  if (!name) throw new RowWriteError('invalid', 'Укажите имя')
  if (!flowerNormalizePhone(phone)) throw new RowWriteError('invalid', 'Укажите телефон')

  const values: Record<string, AppV2Json> = {
    [cfg.clientNameFieldId]: name.slice(0, 120),
    [cfg.clientPhoneFieldId]: phone.slice(0, 40),
    [cfg.clientNoteFieldId]: input.note.trim().slice(0, 2000),
    [cfg.clientDatesFieldId]: serializeFlowerMemorableDates(input.dates),
    [cfg.clientRecipientsFieldId]: serializeFlowerClientRecipients(input.recipients),
  }

  if (!input.clientId) {
    const dup = await findFlowerClientByPhone(write, app, phone)
    if (dup) throw new RowWriteError('invalid', 'Клиент с таким телефоном уже есть')
    values[cfg.clientRemindersFieldId] = serializeFlowerReminderDismissals({})
    const auth = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.clientsTableId, values })
    if (!auth.ok) throw new RowWriteError('denied', auth.error)
    const created = await createRow(write, cfg.clientsTableId, values, actorKind(actor), { origin: 'runtime' })
    return { id: created.id }
  }

  const [row] = await write.tx.select().from(rows).where(and(
    eq(rows.id, input.clientId),
    eq(rows.tableId, cfg.clientsTableId),
    isNull(rows.deletedAt),
  )).limit(1)
  if (!row) throw new RowWriteError('missing', 'Клиент не найден')
  const dup = await findFlowerClientByPhone(write, app, phone)
  if (dup && dup.id !== row.id) throw new RowWriteError('invalid', 'Клиент с таким телефоном уже есть')
  const record = {
    id: row.id,
    tableId: cfg.clientsTableId,
    values: row.data as Record<string, AppV2Json>,
  }
  const auth = authorizeAppV2Write(app, actor, { operation: 'update', row: record, values })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)
  await updateRow(write, cfg.clientsTableId, row.id, values, actorKind(actor), { baseVersion: row.version })
  return { id: row.id }
}

/** Copy an order into Новый with the same composition/recipient/address/card; date/slot left for edit. */
export async function repeatFlowerOrder(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  sourceOrderId: string,
) {
  const cfg = app.flower
  if (!cfg?.ordersTableId || !cfg.orderNumberFieldId || !cfg.orderStatusNew || !cfg.orderStatusFieldId) {
    throw new RowWriteError('denied', 'Заказы не настроены')
  }
  const [source] = await write.tx.select().from(rows).where(and(
    eq(rows.id, sourceOrderId),
    eq(rows.tableId, cfg.ordersTableId),
    isNull(rows.deletedAt),
  )).limit(1)
  if (!source) throw new RowWriteError('missing', 'Заказ не найден')
  const data = source.data as Record<string, unknown>

  const existing = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
  const number = flowerOrderNumber(existing.length)
  const submission = `repeat_${createHash('sha256').update(`${sourceOrderId}:${Date.now()}`).digest('hex').slice(0, 16)}`

  const values: Record<string, AppV2Json> = {
    [cfg.orderNumberFieldId]: number,
    [cfg.orderCreatedAtFieldId!]: String(data[cfg.orderCreatedAtFieldId!] ?? '2026-12-03'),
    [cfg.orderFulfillmentFieldId!]: String(data[cfg.orderFulfillmentFieldId!] ?? ''),
    // Provisional schedule — UI opens a modal to edit date/slot right away.
    [cfg.orderDateFieldId!]: '2026-12-03',
    [cfg.orderSlotFieldId!]: String(data[cfg.orderSlotFieldId!] ?? '11:00–14:00'),
    [cfg.orderClientNameFieldId!]: String(data[cfg.orderClientNameFieldId!] ?? ''),
    [cfg.orderClientPhoneFieldId!]: String(data[cfg.orderClientPhoneFieldId!] ?? ''),
    [cfg.orderRecipientOtherFieldId!]: Boolean(data[cfg.orderRecipientOtherFieldId!]),
    [cfg.orderRecipientNameFieldId!]: String(data[cfg.orderRecipientNameFieldId!] ?? ''),
    [cfg.orderRecipientPhoneFieldId!]: String(data[cfg.orderRecipientPhoneFieldId!] ?? ''),
    [cfg.orderAddressFieldId!]: String(data[cfg.orderAddressFieldId!] ?? ''),
    [cfg.orderCardTextFieldId!]: String(data[cfg.orderCardTextFieldId!] ?? ''),
    [cfg.orderPaymentFieldId!]: String(data[cfg.orderPaymentFieldId!] ?? ''),
    [cfg.orderStatusFieldId]: cfg.orderStatusNew,
    [cfg.orderCartFieldId!]: String(data[cfg.orderCartFieldId!] ?? ''),
    [cfg.orderCompositionFieldId!]: String(data[cfg.orderCompositionFieldId!] ?? ''),
    [cfg.orderTotalFieldId!]: Number(data[cfg.orderTotalFieldId!] ?? 0),
    [cfg.orderSubmissionFieldId!]: submission,
    ...(cfg.orderDeliveryFeeFieldId ? { [cfg.orderDeliveryFeeFieldId]: Number(data[cfg.orderDeliveryFeeFieldId] ?? 0) } : {}),
    ...(cfg.orderStockTakeFieldId ? { [cfg.orderStockTakeFieldId]: '' } : {}),
    ...(cfg.orderStatusHistoryFieldId ? { [cfg.orderStatusHistoryFieldId]: '' } : {}),
  }

  const created = await createRow(write, cfg.ordersTableId, values, actorKind(actor), { origin: 'runtime' })
  return { id: created.id, number }
}
