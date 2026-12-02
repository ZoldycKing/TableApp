import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { formatPurchaseDate } from './purchase-format'
import { flowerAgeDays, flowerFreshnessChoiceId } from './flower-receipt'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

export const FLOWER_WRITEOFF_REASONS = ['Увял', 'Брак', 'Витрина', 'Прочее'] as const
export type FlowerWriteoffReason = (typeof FLOWER_WRITEOFF_REASONS)[number]

export type FlowerWriteoffInput = {
  itemId: string
  qty: number
  reason: FlowerWriteoffReason
  note: string
  date: string
}

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Списание цветка не настроено')
  return app.flower
}

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Списание доступно сотруднику и владельцу')
  }
}

function money(value: number) {
  return Math.round(value * 100) / 100
}

function textOf(value: unknown, label: string, max = 2000) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string') throw new RowWriteError('invalid', `${label} должен быть текстом`)
  const text = value.trim()
  if (text.length > max) throw new RowWriteError('invalid', `${label} не длиннее ${max} символов`)
  return text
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

function isReason(value: string): value is FlowerWriteoffReason {
  return (FLOWER_WRITEOFF_REASONS as readonly string[]).includes(value)
}

function reasonChoiceId(cfg: FlowerConfig, reason: FlowerWriteoffReason): string {
  switch (reason) {
    case 'Увял': return cfg.reasonWilted
    case 'Брак': return cfg.reasonDefect
    case 'Витрина': return cfg.reasonDisplay
    case 'Прочее': return cfg.reasonOther
  }
}

/** Resolve a stored reason choice id or label back to the chip label. */
export function flowerWriteoffReasonLabel(cfg: FlowerConfig, value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return '—'
  if (isReason(raw)) return raw
  if (raw === cfg.reasonWilted) return 'Увял'
  if (raw === cfg.reasonDefect) return 'Брак'
  if (raw === cfg.reasonDisplay) return 'Витрина'
  if (raw === cfg.reasonOther) return 'Прочее'
  if (raw.startsWith('Прочее')) return 'Прочее'
  return raw
}

/** Parse write-off form values (date / item / qty / reason / note). */
export function parseFlowerWriteoff(values: Record<string, AppV2Json>, cfg: FlowerConfig): FlowerWriteoffInput {
  const date = textOf(values[cfg.movementDateFieldId], 'Дата', 80)
  if (!date) throw new RowWriteError('invalid', 'Укажите дату списания')
  if (!calendarDay(date)) throw new RowWriteError('invalid', 'Укажите дату списания')

  const itemIds = relationIds(values[cfg.movementItemFieldId])
  const itemId = itemIds[0] ?? ''
  if (!itemId) throw new RowWriteError('invalid', 'Выберите позицию для списания')

  const qtyRaw = Number(values[cfg.movementQtyFieldId])
  const qty = Math.abs(Math.round(qtyRaw))
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1_000_000) {
    throw new RowWriteError('invalid', 'Укажите целое количество от 1 до 1 000 000')
  }

  const reasonField = textOf(values[cfg.movementReasonFieldId], 'Причина', 200)
  const reasonRaw = flowerWriteoffReasonLabel(cfg, reasonField)
  if (!isReason(reasonRaw)) throw new RowWriteError('invalid', 'Выберите причину списания')
  const note = textOf(values[cfg.movementNoteFieldId], 'Комментарий')
  if (reasonRaw === 'Прочее' && !note) throw new RowWriteError('invalid', 'Для «Прочее» укажите комментарий')

  return { itemId, qty, reason: reasonRaw, note, date }
}

async function liveRows(write: RowTransaction, tableId: string, ids: string[]) {
  if (!ids.length) return []
  return write.tx.select().from(rows).where(and(eq(rows.tableId, tableId), inArray(rows.id, ids), isNull(rows.deletedAt)))
}

async function openBatchesForItem(write: RowTransaction, cfg: FlowerConfig, itemId: string) {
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

/**
 * Single-item flower write-off: FIFO consume open batches (oldest first),
 * negative «Списание» movements, refresh item oldest/freshness.
 */
export async function createFlowerWriteoff(write: RowTransaction, app: AppV2, actor: AppV2Actor, values: Record<string, AppV2Json>) {
  const cfg = flower(app)
  team(actor)
  const input = parseFlowerWriteoff(values, cfg)
  const author = (actor.email || 'Сотрудник').trim().slice(0, 200)

  const decision = authorizeAppV2Write(app, actor, {
    operation: 'create',
    tableId: cfg.movementsTableId,
    values: {
      [cfg.movementKindFieldId]: cfg.typeWriteOff,
      [cfg.movementItemFieldId]: [input.itemId],
      [cfg.movementQtyFieldId]: -input.qty,
      [cfg.movementDateFieldId]: input.date,
      [cfg.movementReasonFieldId]: reasonChoiceId(cfg, input.reason),
      [cfg.movementNoteFieldId]: input.note,
      [cfg.movementNameFieldId]: 'Списание',
      [cfg.movementCostFieldId]: 0,
      [cfg.movementAuthorFieldId]: author,
      [cfg.movementBatchFieldId]: [],
    },
  })
  if (!decision.ok) throw new RowWriteError('denied', decision.error)

  const [item] = await liveRows(write, cfg.itemsTableId, [input.itemId])
  if (!item) throw new RowWriteError('invalid', 'Позиция недоступна')
  const itemData = item.data as Record<string, unknown>
  const itemName = String(itemData[cfg.itemNameFieldId] ?? 'Позиция').trim() || 'Позиция'
  const stock = Number(itemData[cfg.itemStockFieldId])
  const stockValue = Number.isFinite(stock) ? stock : 0
  if (input.qty > stockValue) {
    throw new RowWriteError('invalid', `Нельзя списать больше остатка (${stockValue} шт.)`)
  }

  const batches = await openBatchesForItem(write, cfg, input.itemId)
  const available = batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[cfg.batchRemainingFieldId] || 0), 0)
  if (input.qty > available) {
    throw new RowWriteError('invalid', `Нельзя списать больше остатка (${available} шт.)`)
  }

  const displayDate = formatPurchaseDate(input.date)
  let left = input.qty
  const movementIds: string[] = []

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
      [cfg.movementNameFieldId]: `Списание · ${itemName}`.slice(0, 200),
      [cfg.movementKindFieldId]: cfg.typeWriteOff,
      [cfg.movementItemFieldId]: [input.itemId],
      [cfg.movementBatchFieldId]: [batch.id],
      [cfg.movementQtyFieldId]: -take,
      [cfg.movementDateFieldId]: input.date,
      [cfg.movementNoteFieldId]: input.note,
      [cfg.movementReasonFieldId]: reasonChoiceId(cfg, input.reason),
      [cfg.movementCostFieldId]: cost,
      [cfg.movementAuthorFieldId]: author,
    }, actorKind(actor), { origin: 'runtime' })
    movementIds.push(movement.id)
    left -= take
  }

  if (left > 0) throw new RowWriteError('invalid', 'Не хватило остатка по партиям')

  const remainingBatches = await openBatchesForItem(write, cfg, input.itemId)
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

  return { id: movementIds[0]!, ids: movementIds, label: `Списание · ${displayDate}` }
}
