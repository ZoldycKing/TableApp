import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { Transaction } from '@/lib/db-transaction'
import { parseFlowerCart } from '@/lib/flower-order-shared'
import {
  buildFlowerReportPayload,
  flowerReportCalendarDay,
  flowerReportHour,
  type FlowerReportOrderInput,
  type FlowerReportPayload,
  type FlowerReportRange,
  type FlowerReportSaleInput,
  type FlowerReportWriteoffInput,
} from '@/lib/flower-reports-shared'
import { parseFlowerOrderStatusHistory } from '@/lib/flower-today-shared'
import { flowerWriteoffReasonLabel } from '@/lib/flower-writeoff-shared'

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
}

function num(value: unknown) {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

function dayOf(value: unknown): string {
  return flowerReportCalendarDay(value)
}

function choiceLabel(table: BuilderV2Table | undefined, fieldId: string | undefined, value: unknown) {
  if (!table || !fieldId) return text(value)
  const raw = text(value)
  if (!raw) return ''
  const field = table.fields.find(item => item.id === fieldId)
  return field?.choices?.find(choice => choice.id === raw || choice.name === raw)?.name ?? raw
}

function statusTarget(cfg: NonNullable<AppV2['flower']>, value: string): string {
  if (!value) return 'new'
  if (value === cfg.orderStatusNew) return 'new'
  if (value === cfg.orderStatusCollecting) return 'collecting'
  if (value === cfg.orderStatusReady) return 'ready'
  if (value === cfg.orderStatusInDelivery) return 'delivery'
  if (value === cfg.orderStatusDone || value === cfg.orderStatusDelivered) return 'done'
  if (value === cfg.orderStatusCancelled) return 'cancelled'
  const lower = value.toLowerCase()
  if (lower.includes('нов')) return 'new'
  if (lower.includes('сбор')) return 'collecting'
  if (lower.includes('готов')) return 'ready'
  if (lower.includes('доставк')) return 'delivery'
  if (lower.includes('выполн') || lower.includes('доставлен')) return 'done'
  if (lower.includes('отмен')) return 'cancelled'
  return 'new'
}

function estimateOrderCost(
  cfg: NonNullable<AppV2['flower']>,
  data: Record<string, unknown>,
  bouquetCostByName: Map<string, number>,
) {
  const stockRaw = cfg.orderStockTakeFieldId ? text(data[cfg.orderStockTakeFieldId]) : ''
  if (stockRaw) {
    try {
      const parsed = JSON.parse(stockRaw) as { lines?: { cost?: number; qty?: number }[]; totalCost?: number }
      if (typeof parsed.totalCost === 'number' && Number.isFinite(parsed.totalCost)) return parsed.totalCost
      if (Array.isArray(parsed.lines)) {
        return parsed.lines.reduce((sum, line) => sum + Math.max(0, Number(line.cost) || 0) * Math.max(0, Number(line.qty) || 0), 0)
      }
    } catch {
      // fall through
    }
  }
  const cart = parseFlowerCart(cfg.orderCartFieldId ? text(data[cfg.orderCartFieldId]) : '')
  return cart.items.reduce((sum, item) => {
    const unit = bouquetCostByName.get(item.name) ?? Math.max(0, item.price) * 0.5
    return sum + unit * Math.max(1, item.qty)
  }, 0)
}

function orderFlorist(cfg: NonNullable<AppV2['flower']>, data: Record<string, unknown>) {
  const historyRaw = cfg.orderStatusHistoryFieldId ? text(data[cfg.orderStatusHistoryFieldId]) : ''
  const history = parseFlowerOrderStatusHistory(historyRaw)
  for (const entry of history) {
    if (entry.status === 'collecting' && entry.note.trim()) return entry.note.trim()
  }
  for (const entry of history) {
    if (entry.note.trim()) return entry.note.trim()
  }
  return ''
}

export async function buildFlowerReportsPayload(
  tx: Transaction,
  app: AppV2,
  tables: readonly BuilderV2Table[],
  range: FlowerReportRange,
): Promise<FlowerReportPayload> {
  const cfg = app.flower
  if (!cfg) {
    return buildFlowerReportPayload({ range, sales: [], orders: [], writeoffs: [] })
  }

  const ordersTable = tables.find(table => table.id === cfg.ordersTableId)
  const movementsTable = tables.find(table => table.id === cfg.movementsTableId)

  const bouquetCostByName = new Map<string, number>()
  if (cfg.bouquetsTableId && cfg.bouquetNameFieldId && cfg.bouquetCostFieldId) {
    const bouquetRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.bouquetsTableId), isNull(rows.deletedAt)))
    for (const row of bouquetRows) {
      const data = row.data as Record<string, unknown>
      const name = text(data[cfg.bouquetNameFieldId])
      if (!name) continue
      bouquetCostByName.set(name, num(data[cfg.bouquetCostFieldId]))
    }
  }

  const sales: FlowerReportSaleInput[] = []
  if (cfg.salesTableId && cfg.saleDateFieldId && cfg.salePriceFieldId) {
    const saleRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.salesTableId), isNull(rows.deletedAt)))
    for (const row of saleRows) {
      const data = row.data as Record<string, unknown>
      const rawDate = data[cfg.saleDateFieldId]
      const date = dayOf(rawDate)
      sales.push({
        name: cfg.saleNameFieldId ? text(data[cfg.saleNameFieldId]) : 'Букет',
        date,
        hour: flowerReportHour(rawDate),
        price: num(data[cfg.salePriceFieldId]),
        cost: cfg.saleCostFieldId ? num(data[cfg.saleCostFieldId]) : 0,
        margin: cfg.saleMarginFieldId ? num(data[cfg.saleMarginFieldId]) : num(data[cfg.salePriceFieldId]) - (cfg.saleCostFieldId ? num(data[cfg.saleCostFieldId]) : 0),
        seller: cfg.saleSellerFieldId ? text(data[cfg.saleSellerFieldId]) : '',
      })
    }
  }

  const orders: FlowerReportOrderInput[] = []
  if (cfg.ordersTableId && cfg.orderDateFieldId) {
    const orderRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
    for (const row of orderRows) {
      const data = row.data as Record<string, unknown>
      const rawDate = data[cfg.orderDateFieldId]
      const date = dayOf(rawDate)
      const rawCreated = cfg.orderCreatedAtFieldId ? data[cfg.orderCreatedAtFieldId] : undefined
      // Prefer createdAt: order date is often date-only (Moscow midnight).
      const hour = flowerReportHour(rawCreated) ?? flowerReportHour(rawDate)
      const statusRaw = cfg.orderStatusFieldId ? choiceLabel(ordersTable, cfg.orderStatusFieldId, data[cfg.orderStatusFieldId]) : ''
      const status = statusTarget(cfg, cfg.orderStatusFieldId ? text(data[cfg.orderStatusFieldId]) : statusRaw)
      const fulfillmentId = cfg.orderFulfillmentFieldId ? text(data[cfg.orderFulfillmentFieldId]) : ''
      const fulfillment: FlowerReportOrderInput['fulfillment'] =
        cfg.orderFulfillmentDelivery && fulfillmentId === cfg.orderFulfillmentDelivery ? 'delivery'
          : cfg.orderFulfillmentPickup && fulfillmentId === cfg.orderFulfillmentPickup ? 'pickup'
            : 'other'
      const paymentId = cfg.orderPaymentFieldId ? text(data[cfg.orderPaymentFieldId]) : ''
      const paid = Boolean(cfg.orderPaymentTransfer && paymentId === cfg.orderPaymentTransfer) || status === 'done'
      const cartParsed = parseFlowerCart(cfg.orderCartFieldId ? text(data[cfg.orderCartFieldId]) : '')
      const cart = cartParsed.items.map(item => ({
        name: item.name,
        qty: item.qty,
        price: item.price,
        cost: bouquetCostByName.get(item.name) ?? Math.max(0, item.price) * 0.5,
      }))
      orders.push({
        date,
        hour,
        total: cfg.orderTotalFieldId ? num(data[cfg.orderTotalFieldId]) : 0,
        cost: estimateOrderCost(cfg, data, bouquetCostByName),
        status,
        fulfillment,
        paid,
        cart,
        florist: orderFlorist(cfg, data),
      })
    }
  }

  const writeoffs: FlowerReportWriteoffInput[] = []
  if (cfg.movementsTableId && cfg.movementDateFieldId && cfg.movementKindFieldId) {
    const movementRows = await tx.select().from(rows).where(and(eq(rows.tableId, cfg.movementsTableId), isNull(rows.deletedAt)))
    for (const row of movementRows) {
      const data = row.data as Record<string, unknown>
      const kind = choiceLabel(movementsTable, cfg.movementKindFieldId, data[cfg.movementKindFieldId])
      if (kind !== 'Списание' && text(data[cfg.movementKindFieldId]) !== cfg.typeWriteOff) continue
      const reasonRaw = cfg.movementReasonFieldId
        ? flowerWriteoffReasonLabel(cfg, data[cfg.movementReasonFieldId])
        : ''
      writeoffs.push({
        date: dayOf(data[cfg.movementDateFieldId]),
        reason: reasonRaw,
        cost: cfg.movementCostFieldId ? Math.abs(num(data[cfg.movementCostFieldId])) : 0,
        author: cfg.movementAuthorFieldId ? text(data[cfg.movementAuthorFieldId]) : '',
      })
    }
  }

  return buildFlowerReportPayload({ range, sales, orders, writeoffs })
}
