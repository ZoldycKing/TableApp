import type { AppV2, AppV2Actor } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { parseFlowerBouquetLines } from './flower-bouquet-shared'
import {
  consumeFlowerBatchesFifo,
  openFlowerBatchesForItem,
  restoreFlowerBatches,
  type FlowerStockTakeLine,
} from './flower-fifo'
import { flowerWriteoffAuthorLabel } from './flower-writeoff-shared'
import { parseFlowerCart } from './flower-order-shared'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => (
  actor.id ? { id: actor.id, kind: 'app_user' as const } : { id: 'guest', kind: 'app_user' as const }
)

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Склад цветка не настроен')
  return app.flower
}

function requireOrders(cfg: FlowerConfig) {
  if (!cfg.ordersTableId || !cfg.orderStatusFieldId || !cfg.orderCartFieldId || !cfg.orderNumberFieldId) {
    throw new RowWriteError('denied', 'Онлайн-заказы не настроены')
  }
  return cfg
}

export type FlowerOrderNeed = { itemId: string; name: string; qty: number; available: number }

export type FlowerStockTakePayload = {
  lines: FlowerStockTakeLine[]
  shortfall: boolean
  at: string
}

export function parseFlowerStockTake(raw: unknown): FlowerStockTakePayload | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  try {
    const parsed = JSON.parse(raw) as FlowerStockTakePayload
    if (!Array.isArray(parsed.lines)) return null
    return {
      lines: parsed.lines.filter(line => line.itemId && line.qty > 0 && Array.isArray(line.batches)),
      shortfall: Boolean(parsed.shortfall),
      at: String(parsed.at || ''),
    }
  } catch {
    return null
  }
}

/** Expand cart lines into stem/goods quantities needed from Номенклатура. */
export async function flowerOrderStockNeeds(
  write: RowTransaction,
  cfg: FlowerConfig,
  cartRaw: unknown,
): Promise<Map<string, { name: string; qty: number }>> {
  const cart = parseFlowerCart(cartRaw)
  const needs = new Map<string, { name: string; qty: number }>()
  const add = (itemId: string, name: string, qty: number) => {
    if (!(qty > 0) || !itemId) return
    const prev = needs.get(itemId)
    needs.set(itemId, { name: prev?.name || name, qty: (prev?.qty ?? 0) + qty })
  }

  for (const line of cart.items) {
    if (line.kind === 'bouquet') {
      const bouquet = await lockedRow(write, cfg.bouquetsTableId!, line.productId)
      if (!bouquet || bouquet.deletedAt) throw new RowWriteError('missing', `Букет «${line.name}» не найден`)
      const composition = String((bouquet.data as Record<string, unknown>)[cfg.bouquetCompositionFieldId!] ?? '')
      const stems = parseFlowerBouquetLines(composition)
      if (!stems.length) throw new RowWriteError('invalid', `У «${line.name}» нет состава для списания`)
      for (const stem of stems) {
        if (!stem.itemId) throw new RowWriteError('invalid', `В составе «${line.name}» нет позиции`)
        add(stem.itemId, stem.name || 'Позиция', stem.qty * line.qty)
      }
      continue
    }
    add(line.productId, line.name, line.qty)
  }
  return needs
}

export async function flowerOrderShortagePreview(
  write: RowTransaction,
  cfg: FlowerConfig,
  cartRaw: unknown,
): Promise<FlowerOrderNeed[]> {
  const needs = await flowerOrderStockNeeds(write, cfg, cartRaw)
  const result: FlowerOrderNeed[] = []
  for (const [itemId, need] of needs) {
    const batches = await openFlowerBatchesForItem(write, cfg, itemId)
    const available = batches.reduce((sum, row) => {
      const rem = Number((row.data as Record<string, unknown>)[cfg.batchRemainingFieldId] || 0)
      return sum + (Number.isFinite(rem) && rem > 0 ? rem : 0)
    }, 0)
    if (need.qty > available) {
      result.push({ itemId, name: need.name, qty: need.qty, available })
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

async function refreshItemFreshness(write: RowTransaction, cfg: FlowerConfig, actor: AppV2Actor, itemId: string) {
  const { flowerAgeDays, flowerFreshnessChoiceId } = await import('./flower-receipt')
  const remainingBatches = await openFlowerBatchesForItem(write, cfg, itemId)
  // Include zero/negative batches for oldest date? Prefer positive remaining only (openFlowerBatchesForItem).
  const lockedItem = await lockedRow(write, cfg.itemsTableId, itemId)
  if (!lockedItem || lockedItem.deletedAt) return
  const current = lockedItem.data as Record<string, unknown>
  const typeId = typeof current[cfg.itemTypeFieldId] === 'string' ? current[cfg.itemTypeFieldId] as string : null
  let nextOldest: string | null = null
  for (const batch of remainingBatches) {
    const raw = String((batch.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')
    if (!raw) continue
    if (!nextOldest) nextOldest = raw
  }
  const age = nextOldest ? flowerAgeDays(nextOldest) : 0
  const freshness = nextOldest ? flowerFreshnessChoiceId(cfg, typeId, age) : null
  await updateRow(write, cfg.itemsTableId, itemId, {
    [cfg.itemOldestFieldId]: nextOldest,
    [cfg.itemFreshnessFieldId]: freshness,
  }, actorKind(actor))
}

/**
 * Write off order composition FIFO when moving to «Собирается».
 * Idempotent: if stock take JSON already present, no-op.
 * When forceShortfall, allows negative remaining and flags the take.
 */
export async function assembleFlowerOrderStock(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: { orderId: string; forceShortfall?: boolean; now?: Date },
) {
  const cfg = requireOrders(flower(app))
  if (!cfg.typeSale || !cfg.orderStockTakeFieldId) {
    throw new RowWriteError('denied', 'Списание по заказам не настроено')
  }
  const order = await lockedRow(write, cfg.ordersTableId!, input.orderId)
  if (!order || order.deletedAt) throw new RowWriteError('missing', 'Заказ не найден')
  const data = order.data as Record<string, unknown>
  if (parseFlowerStockTake(data[cfg.orderStockTakeFieldId])) {
    return { ok: true as const, already: true, shortfall: false, shortages: [] as FlowerOrderNeed[] }
  }

  const shortages = await flowerOrderShortagePreview(write, cfg, data[cfg.orderCartFieldId!])
  if (shortages.length && !input.forceShortfall) {
    return { ok: false as const, already: false, shortfall: true, shortages }
  }

  const needs = await flowerOrderStockNeeds(write, cfg, data[cfg.orderCartFieldId!])
  const number = String(data[cfg.orderNumberFieldId!] ?? '')
  const date = String(data[cfg.orderDateFieldId!] ?? '').slice(0, 10) || (input.now ?? new Date()).toISOString().slice(0, 10)
  const author = flowerWriteoffAuthorLabel(actor.email || actor.id || 'Сотрудник')
  const lines: FlowerStockTakeLine[] = []

  for (const [itemId, need] of needs) {
    const result = await consumeFlowerBatchesFifo(write, cfg, actor, {
      itemId,
      qty: need.qty,
      kindChoiceId: cfg.typeSale,
      movementName: `Заказ · ${number || input.orderId}`.slice(0, 200),
      date,
      note: number || input.orderId,
      author,
      allowShortfall: Boolean(input.forceShortfall),
    })
    lines.push({ itemId, name: need.name, qty: need.qty, batches: result.takes })
    await refreshItemFreshness(write, cfg, actor, itemId)
  }

  const payload: FlowerStockTakePayload = {
    lines,
    shortfall: shortages.length > 0,
    at: (input.now ?? new Date()).toISOString(),
  }
  await updateRow(write, cfg.ordersTableId!, input.orderId, {
    [cfg.orderStockTakeFieldId]: JSON.stringify(payload),
  }, actorKind(actor))

  return { ok: true as const, already: false, shortfall: payload.shortfall, shortages }
}

/** Return previously written-off stock (cancel or back to Новый). Idempotent. */
export async function returnFlowerOrderStock(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: { orderId: string; now?: Date },
) {
  const cfg = requireOrders(flower(app))
  if (!cfg.typeSale || !cfg.orderStockTakeFieldId) {
    throw new RowWriteError('denied', 'Возврат по заказам не настроен')
  }
  const order = await lockedRow(write, cfg.ordersTableId!, input.orderId)
  if (!order || order.deletedAt) throw new RowWriteError('missing', 'Заказ не найден')
  const data = order.data as Record<string, unknown>
  const take = parseFlowerStockTake(data[cfg.orderStockTakeFieldId])
  if (!take) return { ok: true as const, already: true }

  const number = String(data[cfg.orderNumberFieldId!] ?? '')
  const date = String(data[cfg.orderDateFieldId!] ?? '').slice(0, 10) || (input.now ?? new Date()).toISOString().slice(0, 10)
  const author = flowerWriteoffAuthorLabel(actor.email || actor.id || 'Сотрудник')

  await restoreFlowerBatches(write, cfg, actor, {
    lines: take.lines,
    kindChoiceId: cfg.typeReceipt ?? cfg.typeSale,
    movementName: `Возврат · ${number || input.orderId}`.slice(0, 200),
    date,
    note: number || input.orderId,
    author,
  })
  for (const line of take.lines) {
    await refreshItemFreshness(write, cfg, actor, line.itemId)
  }
  await updateRow(write, cfg.ordersTableId!, input.orderId, {
    [cfg.orderStockTakeFieldId]: '',
  }, actorKind(actor))
  return { ok: true as const, already: false }
}

export type FlowerOrderStatusTarget =
  | 'new'
  | 'collecting'
  | 'ready'
  | 'delivery'
  | 'done'
  | 'cancelled'

export function flowerOrderStatusId(cfg: FlowerConfig, target: FlowerOrderStatusTarget) {
  const map: Record<FlowerOrderStatusTarget, string | undefined> = {
    new: cfg.orderStatusNew,
    collecting: cfg.orderStatusCollecting,
    ready: cfg.orderStatusReady,
    delivery: cfg.orderStatusInDelivery ?? cfg.orderStatusDelivered,
    done: cfg.orderStatusDone ?? cfg.orderStatusDelivered,
    cancelled: cfg.orderStatusCancelled,
  }
  const id = map[target]
  if (!id) throw new RowWriteError('denied', 'Статус заказа не настроен')
  return id
}

export function flowerOrderStatusTarget(cfg: FlowerConfig, statusId: string): FlowerOrderStatusTarget | null {
  if (statusId === cfg.orderStatusNew) return 'new'
  if (statusId === cfg.orderStatusCollecting) return 'collecting'
  if (statusId === cfg.orderStatusReady) return 'ready'
  if (statusId === cfg.orderStatusInDelivery) return 'delivery'
  if (statusId === cfg.orderStatusDone || statusId === cfg.orderStatusDelivered) return 'done'
  if (statusId === cfg.orderStatusCancelled) return 'cancelled'
  return null
}

/**
 * Change order status with FIFO side effects:
 * - → collecting: write off stock (or return shortage list)
 * - → new / cancelled after take: return stock
 */
export async function updateFlowerOrderStatus(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: {
    orderId: string
    next: FlowerOrderStatusTarget
    forceShortfall?: boolean
    now?: Date
    historyNote?: string
  },
) {
  const cfg = requireOrders(flower(app))
  const order = await lockedRow(write, cfg.ordersTableId!, input.orderId)
  if (!order || order.deletedAt) throw new RowWriteError('missing', 'Заказ не найден')
  const data = order.data as Record<string, unknown>
  const currentId = String(data[cfg.orderStatusFieldId!] ?? '')
  const current = flowerOrderStatusTarget(cfg, currentId)
  const nextId = flowerOrderStatusId(cfg, input.next)

  if (currentId === nextId) {
    return { ok: true as const, shortages: [] as FlowerOrderNeed[], shortfall: false }
  }

  const enteringPipeline = input.next === 'collecting'
    || input.next === 'ready'
    || input.next === 'delivery'
    || input.next === 'done'
  if (enteringPipeline && (current === 'new' || current === 'cancelled' || !current)) {
    const assembled = await assembleFlowerOrderStock(write, app, actor, {
      orderId: input.orderId,
      forceShortfall: input.forceShortfall,
      now: input.now,
    })
    if (!assembled.ok) {
      return { ok: false as const, shortages: assembled.shortages, shortfall: true }
    }
  }

  if (
    (input.next === 'new' || input.next === 'cancelled')
    && (current === 'collecting' || current === 'ready' || current === 'delivery' || current === 'done' || parseFlowerStockTake(data[cfg.orderStockTakeFieldId!]))
  ) {
    await returnFlowerOrderStock(write, app, actor, { orderId: input.orderId, now: input.now })
  }

  const patch: Record<string, unknown> = { [cfg.orderStatusFieldId!]: nextId }
  if (cfg.orderStatusHistoryFieldId) {
    const prev = String(data[cfg.orderStatusHistoryFieldId] ?? '')
    const stamp = (input.now ?? new Date()).toISOString()
    const line = `${stamp}\t${input.next}\t${input.historyNote || ''}`.trim()
    patch[cfg.orderStatusHistoryFieldId] = prev ? `${prev}\n${line}` : line
  }
  await updateRow(write, cfg.ordersTableId!, input.orderId, patch, actorKind(actor))
  return { ok: true as const, shortages: [] as FlowerOrderNeed[], shortfall: false }
}

/** List all order rows (for board / today). */
export async function listFlowerOrders(write: RowTransaction, cfg: FlowerConfig) {
  if (!cfg.ordersTableId) return []
  return write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
}
