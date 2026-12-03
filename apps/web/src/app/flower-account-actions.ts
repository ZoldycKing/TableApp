'use server'

import { appUsers, businessCustomers, rows } from '@tableapp/db'
import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { publishedV2Context, publishedV2Definition, withPublishedV2Read } from '@/lib/builder-v2-published'
import { updateBusinessCustomerContact } from '@/lib/business-customer'
import {
  findFlowerClientByPhone,
  saveFlowerClientCard,
  upsertFlowerClient,
} from '@/lib/flower-clients'
import {
  flowerFormatPhoneDisplay,
  flowerNormalizePhone,
  parseFlowerClientRecipients,
  parseFlowerMemorableDates,
  parseFlowerReminderDismissals,
  serializeFlowerClientRecipients,
  serializeFlowerMemorableDates,
  serializeFlowerReminderDismissals,
  type FlowerClientRecipient,
  type FlowerMemorableDate,
} from '@/lib/flower-clients-shared'
import {
  flowerPhotoStatusLabel,
  parseFlowerPhotoStatus,
  type FlowerPhotoStatus,
} from '@/lib/flower-extras-shared'
import { flowerGlyphForComposition, type FlowerGlyphKey } from '@/lib/flower-glyph'
import { flowerMoney } from '@/lib/flower-money'
import { parseFlowerCart } from '@/lib/flower-order-shared'
import { flowerReportCalendarDay } from '@/lib/flower-reports-shared'
import { builderV2MediaItems } from '@/components/builder/v2/media-values'
import { RowWriteError, updateRow, writeRows, type RowTransaction } from '@/lib/row-mutations'
import type { Transaction } from '@/lib/db-transaction'

export type FlowerAccountOrderDto = {
  id: string
  number: string
  dayLabel: string
  slotLabel: string
  totalLabel: string
  composition: string
  statusLabel: string
  photoToken: string
  photoUrl: string | null
  photoStatus: FlowerPhotoStatus
  photoStatusLabel: string
  catalogArtKey: FlowerGlyphKey | null
  recipient: string
  address: string
  cartJson: string
}

export type FlowerAccountRemindersMap = Record<string, { remindDays: number }>

export type FlowerAccountProfileDto = {
  phone: string
  phoneDisplay: string
  name: string
  email: string
  needsPhone: boolean
  dates: FlowerMemorableDate[]
  recipients: FlowerClientRecipient[]
  reminders: FlowerAccountRemindersMap
  orders: FlowerAccountOrderDto[]
}

function dayLabel(raw: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (!match) return raw || '—'
  return `${match[3]}.${match[2]}.${match[1]}`
}

/** Client-facing photo status copy (cabinet). */
function flowerPhotoStatusClientLabel(status: FlowerPhotoStatus): string {
  if (status === 'sent') return 'Фото отправлено'
  if (status === 'confirmed') return 'Вы одобрили'
  if (status === 'change') return 'Ждём изменения'
  return flowerPhotoStatusLabel(status)
}

function orderStatusLabel(flower: NonNullable<AppV2['flower']>, raw: string): string {
  const value = raw.trim()
  if (!value) return '—'
  if (value === flower.orderStatusNew || value === 'Новый') return 'Новый'
  if (value === flower.orderStatusCollecting || value === 'Собирается') return 'Собирается'
  if (value === flower.orderStatusReady || value === 'Готов') return 'Собирается'
  if (value === flower.orderStatusInDelivery || value === 'В доставке') return 'В доставке'
  if (
    value === flower.orderStatusDone
    || value === flower.orderStatusDelivered
    || value === 'Выполнен'
    || value === 'Доставлен'
  ) return 'Доставлен'
  if (value === flower.orderStatusCancelled || value === 'Отменён') return 'Отменён'
  const lower = value.toLowerCase()
  if (lower.includes('нов')) return 'Новый'
  if (lower.includes('сбор') || lower.includes('готов')) return 'Собирается'
  if (lower.includes('доставк') && !lower.includes('доставлен')) return 'В доставке'
  if (lower.includes('выполн') || lower.includes('доставлен')) return 'Доставлен'
  if (lower.includes('отмен')) return 'Отменён'
  return value
}

function orderPhotoStatus(
  flower: NonNullable<AppV2['flower']>,
  raw: unknown,
): FlowerPhotoStatus {
  const value = String(raw ?? '').trim()
  if (!value) return 'none'
  if (
    value === flower.orderPhotoStatusSent
    || value === 'sent'
    || value === 'Фото отправлено'
  ) return 'sent'
  if (
    value === flower.orderPhotoStatusConfirmed
    || value === 'confirmed'
    || value === 'Клиент одобрил'
    || value === 'Клиент подтвердил'
  ) return 'confirmed'
  if (
    value === flower.orderPhotoStatusChange
    || value === 'change'
    || value === 'Просит изменить'
  ) return 'change'
  return parseFlowerPhotoStatus(value)
}

const REMIND_PREFIX = 'remind:'

function parseAccountReminders(raw: unknown): FlowerAccountRemindersMap {
  const flat = parseFlowerReminderDismissals(raw)
  const out: FlowerAccountRemindersMap = {}
  for (const key of Object.keys(flat)) {
    if (!key.startsWith(REMIND_PREFIX)) continue
    const dateId = key.slice(REMIND_PREFIX.length)
    if (dateId) out[dateId] = { remindDays: 3 }
  }
  return out
}

function mergeRemindersIntoRaw(raw: unknown, reminders: FlowerAccountRemindersMap): string {
  const next = { ...parseFlowerReminderDismissals(raw) }
  for (const key of Object.keys(next)) {
    if (key.startsWith(REMIND_PREFIX)) delete next[key]
  }
  for (const [dateId, value] of Object.entries(reminders)) {
    if (value?.remindDays) next[`${REMIND_PREFIX}${dateId}`] = true
  }
  return serializeFlowerReminderDismissals(next)
}

function isTeam(actor: AppV2Actor) {
  return actor.roleIds.includes('owner') || actor.roleIds.includes('staff')
}

function requireAccountAccess(app: AppV2, actor: AppV2Actor) {
  const cfg = app.flower
  if (!cfg) throw new RowWriteError('denied', 'Склад цветка не настроен')
  const screens = [
    cfg.accountOrdersScreenId,
    cfg.accountDatesScreenId,
    cfg.accountProfileScreenId,
    cfg.clientsScreenId,
  ].filter(Boolean) as string[]
  if (!actor.authenticated || !screens.some(screenId => canOpenAppV2Screen(app, actor, screenId))) {
    throw new RowWriteError('denied', 'Нет доступа')
  }
  if (!actor.email) throw new RowWriteError('denied', 'Для кабинета нужно войти')
  return cfg
}

async function resolveLinkedPhone(tx: Transaction, workspaceId: string, email: string) {
  const [profile] = await tx.select({
    name: businessCustomers.name,
    phone: businessCustomers.phone,
  }).from(businessCustomers).where(and(
    eq(businessCustomers.workspaceId, workspaceId),
    eq(businessCustomers.email, email.trim().toLowerCase()),
  )).limit(1)
  return {
    name: String(profile?.name || '').trim(),
    phone: String(profile?.phone || '').trim(),
  }
}

async function syncAppUserName(tx: Transaction, appId: string, email: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) return
  await tx.update(appUsers).set({ name: trimmed }).where(and(
    eq(appUsers.appId, appId),
    eq(appUsers.email, email.trim().toLowerCase()),
  ))
}

async function loadProfileForActor(
  tx: Transaction,
  app: AppV2,
  actor: AppV2Actor,
  slug: string,
): Promise<FlowerAccountProfileDto> {
  const flower = requireAccountAccess(app, actor)
  const email = actor.email!
  const linked = await resolveLinkedPhone(tx, app.workspaceId, email)
  const phone = linked.phone
  const phoneKey = flowerNormalizePhone(phone)

  let name = linked.name || String(actor.name || '').trim()
  let dates: FlowerMemorableDate[] = []
  let recipients: FlowerClientRecipient[] = []
  let reminders: FlowerAccountRemindersMap = {}
  const orders: FlowerAccountOrderDto[] = []

  if (phoneKey && flower.clientsTableId && flower.clientPhoneFieldId) {
    const clientRows = await tx.select().from(rows).where(and(
      eq(rows.tableId, flower.clientsTableId),
      isNull(rows.deletedAt),
    ))
    const match = clientRows.find(row => {
      const data = row.data as Record<string, unknown>
      return flowerNormalizePhone(String(data[flower.clientPhoneFieldId!] ?? '')) === phoneKey
    })
    if (match) {
      const data = match.data as Record<string, unknown>
      const clientName = String(data[flower.clientNameFieldId!] ?? '').trim()
      if (clientName) name = clientName
      dates = parseFlowerMemorableDates(data[flower.clientDatesFieldId!])
      recipients = parseFlowerClientRecipients(data[flower.clientRecipientsFieldId!])
      reminders = parseAccountReminders(data[flower.clientRemindersFieldId!])
    }
  }

  if (phoneKey && flower.ordersTableId && flower.orderClientPhoneFieldId) {
    const orderRows = await tx.select().from(rows).where(and(
      eq(rows.tableId, flower.ordersTableId),
      isNull(rows.deletedAt),
    ))
    for (const row of orderRows) {
      const data = row.data as Record<string, unknown>
      if (flowerNormalizePhone(String(data[flower.orderClientPhoneFieldId] ?? '')) !== phoneKey) continue
      const day = flowerReportCalendarDay(data[flower.orderDateFieldId!] ?? data[flower.orderCreatedAtFieldId!] ?? '')
      const photoStatus = orderPhotoStatus(flower, data[flower.orderPhotoStatusFieldId!])
      const photoToken = String(data[flower.orderPhotoTokenFieldId!] ?? '').trim()
      const mediaUrl = builderV2MediaItems(data[flower.orderPhotoFieldId!], slug).find(item => item.image)?.url ?? null
      const photoUrl = photoToken
        ? `/api/flower-photo/${encodeURIComponent(slug)}/${encodeURIComponent(photoToken)}`
        : mediaUrl
      const statusRaw = String(data[flower.orderStatusFieldId!] ?? '').trim()
      const cartJson = String(data[flower.orderCartFieldId!] ?? '')
      const cart = parseFlowerCart(cartJson)
      const first = cart.items[0]
      const composition = String(data[flower.orderCompositionFieldId!] ?? first?.compositionText ?? '')
      const glyph = first
        ? flowerGlyphForComposition(first.name, first.compositionText || composition)
        : (composition ? flowerGlyphForComposition(composition, composition) : null)
      orders.push({
        id: row.id,
        number: String(data[flower.orderNumberFieldId!] ?? '—'),
        dayLabel: dayLabel(day),
        slotLabel: String(data[flower.orderSlotFieldId!] ?? '').trim(),
        totalLabel: flowerMoney(Number(data[flower.orderTotalFieldId!] ?? 0)),
        composition,
        statusLabel: orderStatusLabel(flower, statusRaw),
        photoToken,
        photoUrl,
        photoStatus,
        photoStatusLabel: flowerPhotoStatusClientLabel(photoStatus),
        catalogArtKey: glyph?.key ?? null,
        recipient: String(data[flower.orderRecipientNameFieldId!] ?? data[flower.orderClientNameFieldId!] ?? ''),
        address: String(data[flower.orderAddressFieldId!] ?? ''),
        cartJson,
      })
    }
    orders.sort((a, b) => b.number.localeCompare(a.number, 'ru'))
  }

  return {
    phone,
    phoneDisplay: phone ? flowerFormatPhoneDisplay(phone) : '',
    name,
    email,
    needsPhone: !phoneKey,
    dates,
    recipients,
    reminders,
    orders,
  }
}

export async function loadFlowerAccountAction(slug: string): Promise<
  { ok: true; data: FlowerAccountProfileDto } | { ok: false; error: string }
> {
  try {
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      const data = await loadProfileForActor(tx, current.app, current.actor, slug)
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось загрузить кабинет' }
  }
}

export async function linkFlowerAccountPhoneAction(
  slug: string,
  phone: string,
  name?: string,
): Promise<{ ok: true; data: FlowerAccountProfileDto } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireAccountAccess(current.app, current.actor)
      const email = current.actor.email!
      const phoneKey = flowerNormalizePhone(phone)
      if (!phoneKey) throw new RowWriteError('invalid', 'Укажите телефон')
      const displayName = String(name || '').trim() || 'Клиент'
      await updateBusinessCustomerContact(write.tx, current.app.workspaceId, email, displayName, phone.trim())
      await syncAppUserName(write.tx, current.app.id, email, displayName)
      await upsertFlowerClient(write, current.app, current.actor, {
        name: displayName,
        phone: phone.trim(),
      })
    })
    revalidatePath(`/a/${slug}`)
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      const data = await loadProfileForActor(tx, current.app, current.actor, slug)
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить телефон' }
  }
}

async function resolveOwnedClientRow(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
) {
  const flower = requireAccountAccess(app, actor)
  if (!flower.clientsTableId || !flower.clientPhoneFieldId) {
    throw new RowWriteError('denied', 'Клиенты не настроены')
  }
  const linked = await resolveLinkedPhone(write.tx, app.workspaceId, actor.email!)
  const phoneKey = flowerNormalizePhone(linked.phone)
  if (!phoneKey) throw new RowWriteError('invalid', 'Сначала укажите телефон')
  const client = await findFlowerClientByPhone(write, app, phoneKey)
  if (!client) throw new RowWriteError('missing', 'Клиент не найден — оформите заказ или укажите телефон')
  const data = client.data as Record<string, unknown>
  if (flowerNormalizePhone(String(data[flower.clientPhoneFieldId] ?? '')) !== phoneKey && !isTeam(actor)) {
    throw new RowWriteError('denied', 'Нет доступа к этой карточке')
  }
  return { flower, client, data, phoneKey, linked }
}

export async function saveFlowerAccountDatesAction(
  slug: string,
  dates: FlowerMemorableDate[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      const { flower, client, data, linked } = await resolveOwnedClientRow(write, current.app, current.actor)
      const name = (String(data[flower.clientNameFieldId!] ?? '').trim() || linked.name || 'Клиент')
      const phone = String(data[flower.clientPhoneFieldId!] ?? linked.phone).trim()
      const recipients = parseFlowerClientRecipients(data[flower.clientRecipientsFieldId!])
      if (isTeam(current.actor)) {
        await saveFlowerClientCard(write, current.app, current.actor, {
          clientId: client.id,
          name,
          phone,
          note: String(data[flower.clientNoteFieldId!] ?? ''),
          dates,
          recipients,
        })
        return
      }
      // Client path: dates only, never the admin note.
      await updateRow(write, flower.clientsTableId!, client.id, {
        [flower.clientDatesFieldId!]: serializeFlowerMemorableDates(dates) as AppV2Json,
      }, { id: current.actor.id!, kind: 'app_user' }, { baseVersion: client.version })
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить даты' }
  }
}

export async function saveFlowerAccountRecipientsAction(
  slug: string,
  recipients: FlowerClientRecipient[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      const { flower, client, data, linked } = await resolveOwnedClientRow(write, current.app, current.actor)
      const name = (String(data[flower.clientNameFieldId!] ?? '').trim() || linked.name || 'Клиент')
      const phone = String(data[flower.clientPhoneFieldId!] ?? linked.phone).trim()
      const dates = parseFlowerMemorableDates(data[flower.clientDatesFieldId!])
      if (isTeam(current.actor)) {
        await saveFlowerClientCard(write, current.app, current.actor, {
          clientId: client.id,
          name,
          phone,
          note: String(data[flower.clientNoteFieldId!] ?? ''),
          dates,
          recipients,
        })
        return
      }
      await updateRow(write, flower.clientsTableId!, client.id, {
        [flower.clientRecipientsFieldId!]: serializeFlowerClientRecipients(recipients) as AppV2Json,
      }, { id: current.actor.id!, kind: 'app_user' }, { baseVersion: client.version })
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить получателей' }
  }
}

export async function saveFlowerAccountRemindersAction(
  slug: string,
  reminders: FlowerAccountRemindersMap,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      const { flower, client, data } = await resolveOwnedClientRow(write, current.app, current.actor)
      const next = mergeRemindersIntoRaw(data[flower.clientRemindersFieldId!], reminders)
      await updateRow(write, flower.clientsTableId!, client.id, {
        [flower.clientRemindersFieldId!]: next as AppV2Json,
      }, { id: current.actor.id!, kind: 'app_user' }, { baseVersion: client.version })
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить напоминания' }
  }
}

export async function saveFlowerAccountProfileAction(
  slug: string,
  input: { name: string; phone: string },
): Promise<{ ok: true; data: FlowerAccountProfileDto } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireAccountAccess(current.app, current.actor)
      const email = current.actor.email!
      const displayName = String(input.name || '').trim()
      const phone = String(input.phone || '').trim()
      if (!displayName) throw new RowWriteError('invalid', 'Укажите имя')
      if (!flowerNormalizePhone(phone)) throw new RowWriteError('invalid', 'Укажите телефон')
      await updateBusinessCustomerContact(write.tx, current.app.workspaceId, email, displayName, phone)
      await syncAppUserName(write.tx, current.app.id, email, displayName)
      await upsertFlowerClient(write, current.app, current.actor, {
        name: displayName,
        phone,
      })
    })
    revalidatePath(`/a/${slug}`)
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      const data = await loadProfileForActor(tx, current.app, current.actor, slug)
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить профиль' }
  }
}

/** Load cart JSON for «Повторить заказ» (client basket — not staff repeatFlowerOrder). */
export async function loadFlowerAccountOrderCartAction(
  slug: string,
  orderId: string,
): Promise<{ ok: true; cartJson: string; items: ReturnType<typeof parseFlowerCart>['items'] } | { ok: false; error: string }> {
  try {
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      const profile = await loadProfileForActor(tx, current.app, current.actor, slug)
      const order = profile.orders.find(item => item.id === orderId)
      if (!order) throw new RowWriteError('missing', 'Заказ не найден')
      const cart = parseFlowerCart(order.cartJson)
      if (!cart.items.length) throw new RowWriteError('invalid', 'В заказе нет позиций для повтора')
      return { ok: true as const, cartJson: order.cartJson, items: cart.items }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось загрузить заказ' }
  }
}
