import type { AppV2Actor } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { flowerAgeDays, flowerFreshnessChoiceId } from './flower-receipt'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<import('@tableapp/schema/app-v2').AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function money(value: number) {
  return Math.round(value * 100) / 100
}

function relationIds(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
}

function calendarDay(raw: string): string | null {
  const text = raw.trim()
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`
  const dmy = text.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  const iso = Date.parse(text)
  if (!Number.isFinite(iso)) return null
  const date = new Date(iso)
  const yyyy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Open batches for an item, oldest received-at first (FIFO). */
export async function openFlowerBatchesForItem(write: RowTransaction, cfg: FlowerConfig, itemId: string) {
  const all = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.batchesTableId), isNull(rows.deletedAt)))
  const open = all.filter(row => {
    const data = row.data as Record<string, unknown>
    const items = relationIds(data[cfg.batchItemFieldId])
    if (!items.includes(itemId)) return false
    const remaining = Number(data[cfg.batchRemainingFieldId])
    return Number.isFinite(remaining) && remaining > 0
  })
  open.sort((a, b) => {
    const aDay = calendarDay(String((a.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')) || '9999'
    const bDay = calendarDay(String((b.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')) || '9999'
    if (aDay !== bDay) return aDay < bDay ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
  })
  return open
}

export type FlowerFifoConsumeInput = {
  itemId: string
  qty: number
  /** Movement kind choice id (Списание / Продажа). */
  kindChoiceId: string
  movementName: string
  date: string
  note?: string
  reasonChoiceId?: string | null
  author: string
  /** Extra movement fields (e.g. sale link) — optional. */
  extra?: Record<string, unknown>
  /** Allow negative remaining when stock is short (order assemble «Всё равно собрать»). */
  allowShortfall?: boolean
}

export type FlowerStockTakeBatch = { batchId: string; qty: number }
export type FlowerStockTakeLine = { itemId: string; name?: string; qty: number; batches: FlowerStockTakeBatch[] }

/**
 * FIFO consume open batches for one item: decrement remaining, create negative
 * movements, refresh item oldest/freshness. Shared by write-off and sale.
 */
export async function consumeFlowerBatchesFifo(
  write: RowTransaction,
  cfg: FlowerConfig,
  actor: AppV2Actor,
  input: FlowerFifoConsumeInput,
) {
  if (!(input.qty > 0)) throw new RowWriteError('invalid', 'Количество должно быть больше нуля')

  const batches = await openFlowerBatchesForItem(write, cfg, input.itemId)
  const available = batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[cfg.batchRemainingFieldId] || 0), 0)
  if (input.qty > available && !input.allowShortfall) {
    throw new RowWriteError('invalid', `Нельзя списать больше остатка (${available} шт.)`)
  }

  let left = input.qty
  const movementIds: string[] = []
  const takes: FlowerStockTakeBatch[] = []
  let totalCost = 0

  for (const batch of batches) {
    if (left <= 0) break
    const lockedBatch = await lockedRow(write, cfg.batchesTableId, batch.id)
    if (!lockedBatch || lockedBatch.deletedAt) continue
    const data = lockedBatch.data as Record<string, unknown>
    const remaining = Number(data[cfg.batchRemainingFieldId])
    if (!Number.isFinite(remaining) || remaining <= 0) continue
    const take = Math.min(remaining, left)
    const price = Number(data[cfg.batchPriceFieldId])
    const unit = Number.isFinite(price) && price >= 0 ? price : 0
    const cost = money(take * unit)
    await updateRow(write, cfg.batchesTableId, batch.id, {
      [cfg.batchRemainingFieldId]: remaining - take,
    }, actorKind(actor))

    const movement = await createRow(write, cfg.movementsTableId, {
      [cfg.movementNameFieldId]: input.movementName.slice(0, 200),
      [cfg.movementKindFieldId]: input.kindChoiceId,
      [cfg.movementItemFieldId]: [input.itemId],
      [cfg.movementBatchFieldId]: [batch.id],
      [cfg.movementQtyFieldId]: -take,
      [cfg.movementDateFieldId]: input.date,
      [cfg.movementNoteFieldId]: input.note ?? '',
      [cfg.movementReasonFieldId]: input.reasonChoiceId ?? null,
      [cfg.movementCostFieldId]: cost,
      [cfg.movementAuthorFieldId]: input.author,
      ...(input.extra ?? {}),
    }, actorKind(actor), { origin: 'runtime' })
    movementIds.push(movement.id)
    takes.push({ batchId: batch.id, qty: take })
    totalCost = money(totalCost + cost)
    left -= take
  }

  if (left > 0) {
    if (!input.allowShortfall) throw new RowWriteError('invalid', 'Не хватило остатка по партиям')
    // Overdraft on the oldest linked batch (remaining may go negative).
    const all = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.batchesTableId), isNull(rows.deletedAt)))
    const linked = all.filter(row => {
      const data = row.data as Record<string, unknown>
      return relationIds(data[cfg.batchItemFieldId]).includes(input.itemId)
    }).sort((a, b) => {
      const aDay = calendarDay(String((a.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')) || '9999'
      const bDay = calendarDay(String((b.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')) || '9999'
      if (aDay !== bDay) return aDay < bDay ? -1 : 1
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
    })
    const target = linked[0]
    if (!target) throw new RowWriteError('invalid', 'Нет партии для отрицательного остатка')
    const lockedBatch = await lockedRow(write, cfg.batchesTableId, target.id)
    if (!lockedBatch || lockedBatch.deletedAt) throw new RowWriteError('missing', 'Партия недоступна')
    const data = lockedBatch.data as Record<string, unknown>
    const remaining = Number(data[cfg.batchRemainingFieldId]) || 0
    const price = Number(data[cfg.batchPriceFieldId])
    const unit = Number.isFinite(price) && price >= 0 ? price : 0
    const cost = money(left * unit)
    await updateRow(write, cfg.batchesTableId, target.id, {
      [cfg.batchRemainingFieldId]: remaining - left,
    }, actorKind(actor))
    const movement = await createRow(write, cfg.movementsTableId, {
      [cfg.movementNameFieldId]: input.movementName.slice(0, 200),
      [cfg.movementKindFieldId]: input.kindChoiceId,
      [cfg.movementItemFieldId]: [input.itemId],
      [cfg.movementBatchFieldId]: [target.id],
      [cfg.movementQtyFieldId]: -left,
      [cfg.movementDateFieldId]: input.date,
      [cfg.movementNoteFieldId]: `${input.note ?? ''} · минус`.trim(),
      [cfg.movementReasonFieldId]: input.reasonChoiceId ?? null,
      [cfg.movementCostFieldId]: cost,
      [cfg.movementAuthorFieldId]: input.author,
      ...(input.extra ?? {}),
    }, actorKind(actor), { origin: 'runtime' })
    movementIds.push(movement.id)
    takes.push({ batchId: target.id, qty: left })
    totalCost = money(totalCost + cost)
    left = 0
  }

  const remainingBatches = await openFlowerBatchesForItem(write, cfg, input.itemId)
  const lockedItem = await lockedRow(write, cfg.itemsTableId, input.itemId)
  if (!lockedItem || lockedItem.deletedAt) throw new RowWriteError('missing', 'Позиция недоступна')
  const current = lockedItem.data as Record<string, unknown>
  const typeId = typeof current[cfg.itemTypeFieldId] === 'string' ? current[cfg.itemTypeFieldId] as string : null
  let nextOldest: string | null = null
  for (const batch of remainingBatches) {
    const raw = String((batch.data as Record<string, unknown>)[cfg.batchReceivedAtFieldId] ?? '')
    const day = calendarDay(raw)
    if (!day) continue
    if (!nextOldest || day < (calendarDay(nextOldest) || '9999')) nextOldest = raw
  }
  const age = nextOldest ? flowerAgeDays(nextOldest) : 0
  const freshness = nextOldest ? flowerFreshnessChoiceId(cfg, typeId, age) : null
  await updateRow(write, cfg.itemsTableId, input.itemId, {
    [cfg.itemOldestFieldId]: nextOldest,
    [cfg.itemFreshnessFieldId]: freshness,
  }, actorKind(actor))

  return { movementIds, totalCost, takes }
}

/** Put previously consumed qty back onto the same batches (order cancel / back to Новый). */
export async function restoreFlowerBatches(
  write: RowTransaction,
  cfg: FlowerConfig,
  actor: AppV2Actor,
  input: {
    lines: FlowerStockTakeLine[]
    kindChoiceId: string
    movementName: string
    date: string
    note?: string
    author: string
  },
) {
  const movementIds: string[] = []
  for (const line of input.lines) {
    for (const take of line.batches) {
      if (!(take.qty > 0)) continue
      const lockedBatch = await lockedRow(write, cfg.batchesTableId, take.batchId)
      if (!lockedBatch || lockedBatch.deletedAt) throw new RowWriteError('missing', 'Партия для возврата не найдена')
      const data = lockedBatch.data as Record<string, unknown>
      const remaining = Number(data[cfg.batchRemainingFieldId]) || 0
      const price = Number(data[cfg.batchPriceFieldId])
      const unit = Number.isFinite(price) && price >= 0 ? price : 0
      await updateRow(write, cfg.batchesTableId, take.batchId, {
        [cfg.batchRemainingFieldId]: remaining + take.qty,
      }, actorKind(actor))
      const movement = await createRow(write, cfg.movementsTableId, {
        [cfg.movementNameFieldId]: input.movementName.slice(0, 200),
        [cfg.movementKindFieldId]: input.kindChoiceId,
        [cfg.movementItemFieldId]: [line.itemId],
        [cfg.movementBatchFieldId]: [take.batchId],
        [cfg.movementQtyFieldId]: take.qty,
        [cfg.movementDateFieldId]: input.date,
        [cfg.movementNoteFieldId]: input.note ?? '',
        [cfg.movementReasonFieldId]: null,
        [cfg.movementCostFieldId]: money(take.qty * unit),
        [cfg.movementAuthorFieldId]: input.author,
      }, actorKind(actor), { origin: 'runtime' })
      movementIds.push(movement.id)
    }
  }
  return { movementIds }
}
