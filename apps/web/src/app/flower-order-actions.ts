'use server'

import { rows } from '@tableapp/db'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { publishedV2Context, publishedV2Definition, withPublishedV2Read } from '@/lib/builder-v2-published'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { flowerDeliverySlotLabel, normalizeFlowerDelivery } from '@/lib/flower-delivery'
import { flowerMoney } from '@/lib/flower-money'
import {
  flowerOrderStatusTarget,
  updateFlowerOrderStatus,
  type FlowerOrderNeed,
  type FlowerOrderStatusTarget,
} from '@/lib/flower-order-assemble'
import { flowerAgeDays } from '@/lib/flower-receipt'
import {
  FLOWER_TODAY_DAY,
  flowerOrderCompositionShort,
  flowerOrderRecipientDisplay,
  flowerSlotIsCurrent,
  flowerTodayNow,
  formatCountdown,
  slotStartMs,
} from '@/lib/flower-today-shared'
import type { Transaction } from '@/lib/db-transaction'
import { parseFlowerPhotoStatus } from '@/lib/flower-extras-shared'
import { RowWriteError, writeRows } from '@/lib/row-mutations'

export type FlowerTodayOrderDto = {
  id: string
  number: string
  date: string
  slot: string
  status: FlowerOrderStatusTarget
  clientName: string
  recipientName: string
  recipientOther: boolean
  total: number
  composition: string
  paymentLabel: string
  history: string
  photoStatus: import('@/lib/flower-extras-shared').FlowerPhotoStatus
  photoComment: string
  photoToken: string
  photos: unknown
}

export type FlowerTodayAssembleDto = {
  id: string
  number: string
  slot: string
  countdown: string
  overdue: boolean
  recipient: string
  composition: string
}

export type FlowerTodaySlotDto = {
  label: string
  count: number
  max: number | null
  current: boolean
}

export type FlowerSoonSellDto = {
  id: string
  name: string
  qty: number
  daysHeld: number
}

export type FlowerTodayPayload = {
  revenue: number
  revenueLabel: string
  orderCount: number
  inProgress: number
  assembleSoon: FlowerTodayAssembleDto[]
  slots: FlowerTodaySlotDto[]
  soonSell: FlowerSoonSellDto[]
  orders: FlowerTodayOrderDto[]
}

type TodayResult = { ok: true; data: FlowerTodayPayload } | { ok: false; error: string }
type StatusResult =
  | { ok: true }
  | { ok: false; error: string; shortages?: FlowerOrderNeed[] }

/** Calendar day for flower date fields (plain YYYY-MM-DD or UTC-evening ISO of local midnight). */
function dayOf(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const plain = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (plain) return plain[0]
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (iso) {
    let y = Number(iso[1])
    let m = Number(iso[2])
    let d = Number(iso[3])
    const h = Number(iso[4])
    // Local midnight east of UTC often persists as previous day 21:00Z / 22:00Z / …
    if (h >= 12) {
      const next = new Date(Date.UTC(y, m - 1, d + 1))
      y = next.getUTCFullYear()
      m = next.getUTCMonth() + 1
      d = next.getUTCDate()
    }
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw.slice(0, 10)
  const date = new Date(parsed)
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

function num(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function text(value: unknown) {
  return value == null ? '' : String(value)
}

function bool(value: unknown) {
  return value === true || value === 'true'
}

function choiceLabel(tables: readonly BuilderV2Table[], tableId: string, fieldId: string | undefined, choiceId: string) {
  if (!fieldId || !choiceId) return ''
  const field = tables.find(table => table.id === tableId)?.fields.find(item => item.id === fieldId)
  return field?.choices?.find(choice => choice.id === choiceId)?.name ?? ''
}

function requireFlowerAccess(app: AppV2, actor: Awaited<ReturnType<typeof publishedV2Context>>['actor']) {
  const cfg = app.flower
  if (!cfg) throw new RowWriteError('denied', 'Склад цветка не настроен')
  const screens = [cfg.todayScreenId, cfg.ordersScreenId].filter(Boolean) as string[]
  if (!actor.authenticated || !screens.some(screenId => canOpenAppV2Screen(app, actor, screenId))) {
    throw new RowWriteError('denied', 'Нет доступа к заказам')
  }
  return cfg
}

function mapOrder(
  cfg: NonNullable<AppV2['flower']>,
  tables: readonly BuilderV2Table[],
  data: Record<string, unknown>,
  id: string,
): FlowerTodayOrderDto {
  const statusId = String(data[cfg.orderStatusFieldId!] ?? '')
  const status = flowerOrderStatusTarget(cfg, statusId) ?? 'new'
  const clientName = cfg.orderClientNameFieldId ? text(data[cfg.orderClientNameFieldId]) : ''
  const recipientOther = cfg.orderRecipientOtherFieldId ? bool(data[cfg.orderRecipientOtherFieldId]) : false
  const recipientName = cfg.orderRecipientNameFieldId ? text(data[cfg.orderRecipientNameFieldId]) : ''
  const paymentId = cfg.orderPaymentFieldId ? String(data[cfg.orderPaymentFieldId] ?? '') : ''
  const photoStatusRaw = cfg.orderPhotoStatusFieldId ? data[cfg.orderPhotoStatusFieldId] : ''
  const photoStatusLabel = cfg.orderPhotoStatusFieldId
    ? choiceLabel(tables, cfg.ordersTableId!, cfg.orderPhotoStatusFieldId, String(photoStatusRaw ?? ''))
    : ''
  return {
    id,
    number: cfg.orderNumberFieldId ? text(data[cfg.orderNumberFieldId]) : '',
    date: cfg.orderDateFieldId ? dayOf(data[cfg.orderDateFieldId]) : '',
    slot: cfg.orderSlotFieldId ? text(data[cfg.orderSlotFieldId]) : '',
    status,
    clientName,
    recipientName,
    recipientOther,
    total: cfg.orderTotalFieldId ? num(data[cfg.orderTotalFieldId]) : 0,
    composition: cfg.orderCompositionFieldId ? text(data[cfg.orderCompositionFieldId]) : '',
    paymentLabel: choiceLabel(tables, cfg.ordersTableId!, cfg.orderPaymentFieldId, paymentId) || '—',
    history: cfg.orderStatusHistoryFieldId ? text(data[cfg.orderStatusHistoryFieldId]) : '',
    photoStatus: parseFlowerPhotoStatus(photoStatusLabel || photoStatusRaw),
    photoComment: cfg.orderPhotoCommentFieldId ? text(data[cfg.orderPhotoCommentFieldId]) : '',
    photoToken: cfg.orderPhotoTokenFieldId ? text(data[cfg.orderPhotoTokenFieldId]) : '',
    photos: cfg.orderPhotoFieldId ? data[cfg.orderPhotoFieldId] ?? [] : [],
  }
}

async function buildTodayPayload(
  tx: Transaction,
  app: AppV2,
  tables: readonly BuilderV2Table[],
  now: Date,
): Promise<FlowerTodayPayload> {
  const cfg = app.flower!
  const delivery = normalizeFlowerDelivery(cfg.delivery)
  const nowMs = now.getTime()
  const twoHoursMs = 2 * 60 * 60 * 1000

  const orderRows = cfg.ordersTableId
    ? await tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
    : []
  const orders = orderRows.map(row => mapOrder(cfg, tables, row.data as Record<string, unknown>, row.id))
    .sort((a, b) => b.date.localeCompare(a.date) || a.number.localeCompare(b.number, 'ru'))

  const assembleSoon: FlowerTodayAssembleDto[] = []
  const slotCounts = new Map<string, number>()

  for (const row of orderRows) {
    const data = row.data as Record<string, unknown>
    const order = mapOrder(cfg, tables, data, row.id)
    if (order.date !== FLOWER_TODAY_DAY) continue

    const fulfillmentId = cfg.orderFulfillmentFieldId ? String(data[cfg.orderFulfillmentFieldId] ?? '') : ''
    const isDelivery = Boolean(cfg.orderFulfillmentDelivery && fulfillmentId === cfg.orderFulfillmentDelivery)
    if (isDelivery && order.slot && order.status !== 'cancelled') {
      slotCounts.set(order.slot, (slotCounts.get(order.slot) ?? 0) + 1)
    }

    if (order.status !== 'new') continue
    const startMs = slotStartMs(order.date, order.slot, nowMs)
    if (startMs == null) continue
    if (startMs > nowMs + twoHoursMs) continue
    const { text: countdown, overdue } = formatCountdown(startMs, nowMs)
    assembleSoon.push({
      id: order.id,
      number: order.number || '—',
      slot: order.slot || '—',
      countdown,
      overdue,
      recipient: flowerOrderRecipientDisplay(order),
      composition: flowerOrderCompositionShort(order.composition),
    })
  }

  assembleSoon.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.countdown.localeCompare(b.countdown, 'ru'))

  let currentClaimed = false
  const slots: FlowerTodaySlotDto[] = delivery.slots
    .filter(slot => slot.enabled)
    .map(slot => {
      const label = flowerDeliverySlotLabel(slot)
      const isCurrent = !currentClaimed && flowerSlotIsCurrent(label, nowMs)
      if (isCurrent) currentClaimed = true
      return {
        label,
        count: slotCounts.get(label) ?? slotCounts.get(slot.label) ?? 0,
        max: slot.maxOrders,
        current: isCurrent,
      }
    })

  let revenue = 0
  if (cfg.salesTableId && cfg.saleDateFieldId && cfg.salePriceFieldId) {
    const saleRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.salesTableId), isNull(rows.deletedAt)))
    for (const row of saleRows) {
      const data = row.data as Record<string, unknown>
      if (dayOf(data[cfg.saleDateFieldId]) !== FLOWER_TODAY_DAY) continue
      revenue += num(data[cfg.salePriceFieldId])
    }
  }
  // Paid orders today: transfer payment or already completed (sales + paid orders).
  for (const row of orderRows) {
    const data = row.data as Record<string, unknown>
    const order = mapOrder(cfg, tables, data, row.id)
    if (order.date !== FLOWER_TODAY_DAY || order.status === 'cancelled') continue
    const paymentId = cfg.orderPaymentFieldId ? String(data[cfg.orderPaymentFieldId] ?? '') : ''
    const paid = (cfg.orderPaymentTransfer && paymentId === cfg.orderPaymentTransfer) || order.status === 'done'
    if (paid) revenue += order.total
  }

  const todayOrders = orders.filter(order => order.date === FLOWER_TODAY_DAY && order.status !== 'cancelled')
  const orderCount = todayOrders.length
  const inProgress = todayOrders.filter(order => order.status === 'collecting' || order.status === 'ready' || order.status === 'delivery').length

  const soonSell: FlowerSoonSellDto[] = []
  if (cfg.itemsTableId && cfg.freshnessSoon && cfg.itemFreshnessFieldId && cfg.itemNameFieldId) {
    const itemRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.itemsTableId), isNull(rows.deletedAt)))
    const batchRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.batchesTableId), isNull(rows.deletedAt)))
    for (const row of itemRows) {
      const data = row.data as Record<string, unknown>
      if (String(data[cfg.itemFreshnessFieldId] ?? '') !== cfg.freshnessSoon) continue
      const qty = batchRows.reduce((sum, batch) => {
        const batchData = batch.data as Record<string, unknown>
        const linked = batchData[cfg.batchItemFieldId]
        const ids = Array.isArray(linked) ? linked : typeof linked === 'string' ? [linked] : []
        if (!ids.includes(row.id)) return sum
        const rem = Number(batchData[cfg.batchRemainingFieldId] || 0)
        return sum + (Number.isFinite(rem) && rem > 0 ? rem : 0)
      }, 0)
      const oldest = cfg.itemOldestFieldId ? text(data[cfg.itemOldestFieldId]) : ''
      let daysHeld = 0
      if (oldest) {
        try { daysHeld = flowerAgeDays(oldest, now) } catch { daysHeld = 0 }
      } else if (cfg.itemAgeFieldId) {
        daysHeld = Math.max(0, Math.trunc(num(data[cfg.itemAgeFieldId])))
      }
      soonSell.push({
        id: row.id,
        name: text(data[cfg.itemNameFieldId]),
        qty,
        daysHeld,
      })
    }
    soonSell.sort((a, b) => b.daysHeld - a.daysHeld || a.name.localeCompare(b.name, 'ru'))
  }

  return {
    revenue,
    revenueLabel: flowerMoney(revenue),
    orderCount,
    inProgress,
    assembleSoon,
    slots,
    soonSell,
    orders,
  }
}

export async function loadFlowerTodayAction(slug: string): Promise<TodayResult> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      requireFlowerAccess(current.app, current.actor)
      const data = await buildTodayPayload(tx, current.app, current.tables, flowerTodayNow())
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось загрузить «Сегодня».' }
  }
}

const STATUS_TARGETS = new Set<FlowerOrderStatusTarget>(['new', 'collecting', 'ready', 'delivery', 'done', 'cancelled'])

export async function updatePublishedFlowerOrderStatusAction(
  slug: string,
  input: { orderId: string; next: FlowerOrderStatusTarget; forceShortfall?: boolean },
): Promise<StatusResult> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  if (!input || typeof input !== 'object' || typeof input.orderId !== 'string' || !input.orderId) {
    return { ok: false, error: 'Проверьте заказ' }
  }
  if (!STATUS_TARGETS.has(input.next)) return { ok: false, error: 'Недопустимый статус' }
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const result = await writeRows(definition.app.workspaceId, async context => {
      const current = await publishedV2Context(slug, context.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      const updated = await updateFlowerOrderStatus(context, current.app, current.actor, {
        orderId: input.orderId,
        next: input.next,
        forceShortfall: Boolean(input.forceShortfall),
        now: flowerTodayNow(),
      })
      if (!updated.ok) {
        return { ok: false as const, error: 'Не хватает цветов на складе', shortages: updated.shortages }
      }
      return { ok: true as const }
    })
    if (result.ok) {
      revalidatePath(`/a/${encodeURIComponent(slug)}`)
      revalidatePath('/apps')
    }
    return result
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось обновить статус.' }
  }
}