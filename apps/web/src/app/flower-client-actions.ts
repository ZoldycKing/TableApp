'use server'

import { rows } from '@tableapp/db'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { publishedV2Context, publishedV2Definition, withPublishedV2Read } from '@/lib/builder-v2-published'
import {
  dismissFlowerClientReminder,
  repeatFlowerOrder,
  saveFlowerClientCard,
} from '@/lib/flower-clients'
import {
  FLOWER_TODAY_DAY,
  flowerDaysUntil,
  flowerFormatPhoneDisplay,
  flowerMemorableDateLabel,
  flowerMemorableDateSummary,
  flowerMemorableInReminderWindow,
  flowerNearestMemorable,
  flowerNextMemorableOccurrence,
  flowerNormalizePhone,
  flowerRelativeDayLabel,
  flowerReminderDismissalKey,
  parseFlowerClientRecipients,
  parseFlowerMemorableDates,
  parseFlowerReminderDismissals,
  type FlowerClientRecipient,
  type FlowerMemorableDate,
} from '@/lib/flower-clients-shared'
import { flowerMoney } from '@/lib/flower-money'
import { RowWriteError, writeRows } from '@/lib/row-mutations'
import type { Transaction } from '@/lib/db-transaction'

export type FlowerClientListItem = {
  id: string
  name: string
  phone: string
  phoneDisplay: string
  orderCount: number
  totalSpent: number
  totalSpentLabel: string
  lastOrderDay: string
  lastOrderLabel: string
  nearestDate: string
  nearestSummary: string
  soonHoliday: boolean
  regular: boolean
  dormant: boolean
}

export type FlowerClientHolidayDto = {
  clientId: string
  clientName: string
  phone: string
  phoneHref: string
  occasion: string
  dateLabel: string
  relativeLabel: string
  dateId: string
  year: number
  lastBouquet: string
  lastOrderId: string
  daysUntil: number
}

export type FlowerClientOrderDto = {
  id: string
  number: string
  day: string
  dayLabel: string
  total: number
  totalLabel: string
  composition: string
  status: string
  recipient: string
  address: string
  cardText: string
}

export type FlowerClientCardDto = {
  id: string
  name: string
  phone: string
  note: string
  dates: FlowerMemorableDate[]
  recipients: FlowerClientRecipient[]
  orders: FlowerClientOrderDto[]
  orderCount: number
  totalSpentLabel: string
  lastOrderId: string
}

function requireFlowerAccess(app: AppV2, actor: Awaited<ReturnType<typeof publishedV2Context>>['actor']) {
  const cfg = app.flower
  if (!cfg) throw new RowWriteError('denied', 'Склад цветка не настроен')
  const screens = [cfg.clientsScreenId, cfg.todayScreenId, cfg.ordersScreenId].filter(Boolean) as string[]
  if (!actor.authenticated || !screens.some(screenId => canOpenAppV2Screen(app, actor, screenId))) {
    throw new RowWriteError('denied', 'Нет доступа')
  }
}

function dayOf(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const plain = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (plain) return plain[0]
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  return raw.slice(0, 10)
}

function dayLabel(raw: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw)
  if (!match) return raw || '—'
  return `${match[3]}.${match[2]}.${match[1]}`
}

type SoftTable = {
  id: string
  rows: { id: string; values: Record<string, unknown> }[]
}

function collectSpendByPhone(app: AppV2, tables: SoftTable[]) {
  const flower = app.flower!
  const map = new Map<string, { count: number; total: number; lastDay: string; lastBouquet: string; lastOrderId: string }>()
  const bump = (phone: string, day: string, total: number, bouquet: string, orderId = '') => {
    const key = flowerNormalizePhone(phone)
    if (!key) return
    const prev = map.get(key) || { count: 0, total: 0, lastDay: '', lastBouquet: '', lastOrderId: '' }
    const newer = !prev.lastDay || day > prev.lastDay
    const next = {
      count: prev.count + 1,
      total: prev.total + (Number.isFinite(total) ? total : 0),
      lastDay: newer ? day : prev.lastDay,
      lastBouquet: newer ? bouquet : prev.lastBouquet,
      lastOrderId: newer && orderId ? orderId : prev.lastOrderId,
    }
    map.set(key, next)
  }

  if (flower.ordersTableId && flower.orderClientPhoneFieldId) {
    const table = tables.find(item => item.id === flower.ordersTableId)
    for (const row of table?.rows ?? []) {
      const phone = String(row.values[flower.orderClientPhoneFieldId] ?? '')
      const day = dayOf(row.values[flower.orderDateFieldId!] ?? row.values[flower.orderCreatedAtFieldId!] ?? '')
      const total = Number(row.values[flower.orderTotalFieldId!] ?? 0)
      const composition = String(row.values[flower.orderCompositionFieldId!] ?? '')
      const status = String(row.values[flower.orderStatusFieldId!] ?? '')
      if (flower.orderStatusCancelled && status === flower.orderStatusCancelled) continue
      bump(phone, day, total, composition, row.id)
    }
  }
  if (flower.salesTableId && flower.saleClientPhoneFieldId) {
    const table = tables.find(item => item.id === flower.salesTableId)
    for (const row of table?.rows ?? []) {
      const phone = String(row.values[flower.saleClientPhoneFieldId] ?? '')
      const day = dayOf(row.values[flower.saleDateFieldId!] ?? '')
      const total = Number(row.values[flower.salePriceFieldId!] ?? 0)
      const composition = String(row.values[flower.saleCompositionTextFieldId!] ?? row.values[flower.saleNameFieldId!] ?? '')
      bump(phone, day, total, composition)
    }
  }
  return map
}

async function loadTables(tx: Transaction, app: AppV2): Promise<SoftTable[]> {
  const ids = [app.flower?.clientsTableId, app.flower?.ordersTableId, app.flower?.salesTableId].filter(Boolean) as string[]
  const result: SoftTable[] = []
  for (const tableId of ids) {
    const list = await tx.select().from(rows).where(and(eq(rows.tableId, tableId), isNull(rows.deletedAt)))
    result.push({
      id: tableId,
      rows: list.map(row => ({ id: row.id, values: row.data as Record<string, unknown> })),
    })
  }
  return result
}

export async function loadFlowerClientsAction(slug: string): Promise<
  { ok: true; data: FlowerClientListItem[] } | { ok: false; error: string }
> {
  try {
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      requireFlowerAccess(current.app, current.actor)
      const flower = current.app.flower
      if (!flower?.clientsTableId) return { ok: true as const, data: [] }
      const tables = await loadTables(tx, current.app)
      const spend = collectSpendByPhone(current.app, tables)
      const clients = tables.find(item => item.id === flower.clientsTableId)
      const items: FlowerClientListItem[] = (clients?.rows ?? []).map(row => {
        const name = String(row.values[flower.clientNameFieldId!] ?? '') || '—'
        const phone = String(row.values[flower.clientPhoneFieldId!] ?? '')
        const key = flowerNormalizePhone(phone)
        const stats = spend.get(key) || { count: 0, total: 0, lastDay: '', lastBouquet: '', lastOrderId: '' }
        const dates = parseFlowerMemorableDates(row.values[flower.clientDatesFieldId!])
        const nearest = flowerNearestMemorable(dates)
        const nearestNext = nearest ? flowerNextMemorableOccurrence(nearest) : ''
        const soonHoliday = Boolean(nearest && flowerDaysUntil(nearestNext) <= 14)
        const dormant = !stats.lastDay || flowerDaysUntil(FLOWER_TODAY_DAY, stats.lastDay) >= 30
        return {
          id: row.id,
          name,
          phone,
          phoneDisplay: flowerFormatPhoneDisplay(phone),
          orderCount: stats.count,
          totalSpent: stats.total,
          totalSpentLabel: stats.count > 0 ? flowerMoney(stats.total) : '—',
          lastOrderDay: stats.lastDay,
          lastOrderLabel: stats.lastDay ? dayLabel(stats.lastDay) : '—',
          nearestDate: nearestNext,
          nearestSummary: nearest ? flowerMemorableDateSummary(nearest) : '—',
          soonHoliday,
          regular: stats.count >= 3,
          dormant,
        }
      })
      items.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
      return { ok: true as const, data: items }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось загрузить клиентов' }
  }
}

export async function loadFlowerClientCardAction(slug: string, clientId: string): Promise<
  { ok: true; data: FlowerClientCardDto } | { ok: false; error: string }
> {
  try {
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      requireFlowerAccess(current.app, current.actor)
      const flower = current.app.flower!
      if (!flower.clientsTableId) throw new RowWriteError('denied', 'Клиенты не настроены')
      const tables = await loadTables(tx, current.app)
      const clients = tables.find(item => item.id === flower.clientsTableId)
      const row = clients?.rows.find(item => item.id === clientId)
      if (!row) throw new RowWriteError('missing', 'Клиент не найден')
      const phone = String(row.values[flower.clientPhoneFieldId!] ?? '')
      const key = flowerNormalizePhone(phone)
      const spend = collectSpendByPhone(current.app, tables).get(key) || { count: 0, total: 0, lastDay: '', lastBouquet: '', lastOrderId: '' }
      const ordersTable = tables.find(item => item.id === flower.ordersTableId)
      const orders: FlowerClientOrderDto[] = (ordersTable?.rows ?? [])
        .filter(item => flowerNormalizePhone(String(item.values[flower.orderClientPhoneFieldId!] ?? '')) === key)
        .map(item => ({
          id: item.id,
          number: String(item.values[flower.orderNumberFieldId!] ?? '—'),
          day: dayOf(item.values[flower.orderDateFieldId!] ?? ''),
          dayLabel: dayLabel(dayOf(item.values[flower.orderDateFieldId!] ?? '')),
          total: Number(item.values[flower.orderTotalFieldId!] ?? 0),
          totalLabel: flowerMoney(Number(item.values[flower.orderTotalFieldId!] ?? 0)),
          composition: String(item.values[flower.orderCompositionFieldId!] ?? ''),
          status: String(item.values[flower.orderStatusFieldId!] ?? ''),
          recipient: String(item.values[flower.orderRecipientNameFieldId!] ?? item.values[flower.orderClientNameFieldId!] ?? ''),
          address: String(item.values[flower.orderAddressFieldId!] ?? ''),
          cardText: String(item.values[flower.orderCardTextFieldId!] ?? ''),
        }))
        .sort((a, b) => b.day.localeCompare(a.day))
      return {
        ok: true as const,
        data: {
          id: row.id,
          name: String(row.values[flower.clientNameFieldId!] ?? ''),
          phone,
          note: String(row.values[flower.clientNoteFieldId!] ?? ''),
          dates: parseFlowerMemorableDates(row.values[flower.clientDatesFieldId!]),
          recipients: parseFlowerClientRecipients(row.values[flower.clientRecipientsFieldId!]),
          orders,
          orderCount: spend.count,
          totalSpentLabel: spend.count > 0 ? flowerMoney(spend.total) : '—',
          lastOrderId: spend.lastOrderId,
        },
      }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось открыть клиента' }
  }
}

export async function loadFlowerClientHolidaysAction(slug: string): Promise<
  { ok: true; data: FlowerClientHolidayDto[] } | { ok: false; error: string }
> {
  try {
    return await withPublishedV2Read(async (tx: Transaction) => {
      const current = await publishedV2Context(slug, tx)
      requireFlowerAccess(current.app, current.actor)
      const flower = current.app.flower
      if (!flower?.clientsTableId) return { ok: true as const, data: [] }
      const tables = await loadTables(tx, current.app)
      const spend = collectSpendByPhone(current.app, tables)
      const clients = tables.find(item => item.id === flower.clientsTableId)
      const year = Number(FLOWER_TODAY_DAY.slice(0, 4))
      const out: FlowerClientHolidayDto[] = []
      for (const row of clients?.rows ?? []) {
        const dates = parseFlowerMemorableDates(row.values[flower.clientDatesFieldId!])
        const dismissed = parseFlowerReminderDismissals(row.values[flower.clientRemindersFieldId!])
        const phone = String(row.values[flower.clientPhoneFieldId!] ?? '')
        const key = flowerNormalizePhone(phone)
        const stats = spend.get(key)
        for (const item of dates) {
          if (!flowerMemorableInReminderWindow(item)) continue
          if (dismissed[flowerReminderDismissalKey(item.id, year)]) continue
          const next = flowerNextMemorableOccurrence(item)
          const daysUntil = flowerDaysUntil(next)
          out.push({
            clientId: row.id,
            clientName: String(row.values[flower.clientNameFieldId!] ?? '—'),
            phone,
            phoneHref: `tel:${phone.replace(/[^\d+]/g, '')}`,
            occasion: item.title,
            dateLabel: flowerMemorableDateLabel(item),
            relativeLabel: flowerRelativeDayLabel(daysUntil),
            dateId: item.id,
            year,
            lastBouquet: stats?.lastBouquet || '',
            lastOrderId: stats?.lastOrderId || '',
            daysUntil,
          })
        }
      }
      out.sort((a, b) => a.daysUntil - b.daysUntil || a.clientName.localeCompare(b.clientName, 'ru'))
      return { ok: true as const, data: out }
    })
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось загрузить праздники' }
  }
}

export async function saveFlowerClientAction(
  slug: string,
  input: {
    clientId?: string
    name: string
    phone: string
    note: string
    dates: FlowerMemorableDate[]
    recipients: FlowerClientRecipient[]
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const id = await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      const saved = await saveFlowerClientCard(write, current.app, current.actor, input)
      return saved.id
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true, id }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : error instanceof Error ? error.message : 'Не удалось сохранить' }
  }
}

export async function dismissFlowerReminderAction(
  slug: string,
  input: { clientId: string; dateId: string; year: number },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      await dismissFlowerClientReminder(write, current.app, current.actor, input)
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось скрыть' }
  }
}

export async function repeatFlowerOrderAction(
  slug: string,
  orderId: string,
): Promise<{ ok: true; id: string; number: string } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const result = await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      return repeatFlowerOrder(write, current.app, current.actor, orderId)
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true, ...result }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось повторить заказ' }
  }
}

export async function updateRepeatedOrderScheduleAction(
  slug: string,
  input: { orderId: string; date: string; slot: string },
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    await writeRows(definition.app.workspaceId, async write => {
      const current = await publishedV2Context(slug, write.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      const flower = current.app.flower!
      if (!flower.ordersTableId || !flower.orderDateFieldId || !flower.orderSlotFieldId) {
        throw new RowWriteError('denied', 'Заказы не настроены')
      }
      const date = input.date.trim()
      const slot = input.slot.trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RowWriteError('invalid', 'Укажите дату')
      if (!slot) throw new RowWriteError('invalid', 'Укажите интервал')
      const { updateRow } = await import('@/lib/row-mutations')
      await updateRow(write, flower.ordersTableId, input.orderId, {
        [flower.orderDateFieldId]: date,
        [flower.orderSlotFieldId]: slot,
      }, { id: current.actor.id, kind: 'app_user' })
    })
    revalidatePath(`/a/${slug}`)
    return { ok: true }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Не удалось сохранить дату' }
  }
}
