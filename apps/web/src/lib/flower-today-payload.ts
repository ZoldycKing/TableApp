import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { flowerDeliverySlotLabel, normalizeFlowerDelivery } from '@/lib/flower-delivery'
import { flowerMoney } from '@/lib/flower-money'
import { flowerOrderStatusTarget, type FlowerOrderStatusTarget } from '@/lib/flower-today-shared'
import { flowerReportCalendarDay } from '@/lib/flower-reports-shared'
import { parseFlowerPhotoStatus } from '@/lib/flower-extras-shared'
import {
  flowerOrderCompositionShort,
  flowerOrderRecipientDisplay,
  flowerSlotIsCurrent,
  flowerTodayDay,
  flowerTodayNow,
  formatCountdown,
  slotStartMs,
} from '@/lib/flower-today-shared'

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

type RowLike = { id: string; tableId: string; data?: Record<string, unknown>; values?: Record<string, unknown> }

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

/** Whole calendar days from receivedAt to asOf (UTC date parts) — client-safe. */
function flowerAgeDays(receivedAt: string, asOf = new Date()): number {
  const day = flowerReportCalendarDay(receivedAt)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 0
  const [y, m, d] = day.split('-').map(Number)
  const start = Date.UTC(y!, m! - 1, d!)
  const end = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate())
  return Math.max(0, Math.round((end - start) / 86_400_000))
}

function rowData(row: RowLike): Record<string, unknown> {
  return row.data ?? row.values ?? {}
}

function choiceLabel(tables: readonly BuilderV2Table[], tableId: string, fieldId: string | undefined, choiceId: string) {
  if (!fieldId || !choiceId) return ''
  const field = tables.find(table => table.id === tableId)?.fields.find(item => item.id === fieldId)
  return field?.choices?.find(choice => choice.id === choiceId)?.name ?? ''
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
    date: cfg.orderDateFieldId ? flowerReportCalendarDay(data[cfg.orderDateFieldId]) : '',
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

/** Build «Сегодня» KPIs from in-memory rows (gallery demos and published reads). */
export function buildFlowerTodayPayload(input: {
  app: AppV2
  tables: readonly BuilderV2Table[]
  rows: readonly RowLike[]
  now?: Date
}): FlowerTodayPayload {
  const now = input.now ?? flowerTodayNow()
  const today = flowerTodayDay(now)
  const cfg = input.app.flower!
  const delivery = normalizeFlowerDelivery(cfg.delivery)
  const nowMs = now.getTime()
  const twoHoursMs = 2 * 60 * 60 * 1000
  const ofTable = (tableId: string | undefined) => input.rows.filter(row => tableId && row.tableId === tableId)

  const orderRows = ofTable(cfg.ordersTableId)
  const orders = orderRows.map(row => mapOrder(cfg, input.tables, rowData(row), row.id))
    .sort((a, b) => b.date.localeCompare(a.date) || a.number.localeCompare(b.number, 'ru'))

  const assembleSoon: FlowerTodayAssembleDto[] = []
  const slotCounts = new Map<string, number>()

  for (const row of orderRows) {
    const data = rowData(row)
    const order = mapOrder(cfg, input.tables, data, row.id)
    if (order.date !== today) continue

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
  let saleCount = 0
  if (cfg.salesTableId && cfg.saleDateFieldId && cfg.salePriceFieldId) {
    for (const row of ofTable(cfg.salesTableId)) {
      const data = rowData(row)
      if (flowerReportCalendarDay(data[cfg.saleDateFieldId]) !== today) continue
      revenue += num(data[cfg.salePriceFieldId])
      saleCount += 1
    }
  }
  for (const row of orderRows) {
    const data = rowData(row)
    const order = mapOrder(cfg, input.tables, data, row.id)
    if (order.date !== today || order.status === 'cancelled') continue
    const paymentId = cfg.orderPaymentFieldId ? String(data[cfg.orderPaymentFieldId] ?? '') : ''
    const paid = (cfg.orderPaymentTransfer && paymentId === cfg.orderPaymentTransfer) || order.status === 'done'
    if (paid) revenue += order.total
  }

  const todayOrders = orders.filter(order => order.date === today && order.status !== 'cancelled')
  const orderCount = saleCount + todayOrders.length
  const inProgress = todayOrders.filter(order => order.status === 'collecting' || order.status === 'ready' || order.status === 'delivery').length

  const soonSell: FlowerSoonSellDto[] = []
  if (cfg.itemsTableId && cfg.freshnessSoon && cfg.itemFreshnessFieldId && cfg.itemNameFieldId) {
    const batchRows = ofTable(cfg.batchesTableId)
    for (const row of ofTable(cfg.itemsTableId)) {
      const data = rowData(row)
      if (String(data[cfg.itemFreshnessFieldId] ?? '') !== cfg.freshnessSoon) continue
      const qty = batchRows.reduce((sum, batch) => {
        const batchData = rowData(batch)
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
