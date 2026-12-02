import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { rows, tables } from '@tableapp/db'
import { formatPurchaseDate } from './purchase-format'
import { createRow, lockedRow, mutationFields, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

export type FlowerLineInput = { itemId: string; qty: number; price: number }

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Приёмка цветка не настроена')
  return app.flower
}

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Приёмка доступна сотруднику и владельцу')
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

/** Whole calendar days from receivedAt to asOf (UTC date parts). */
export function flowerAgeDays(receivedAt: string, asOf = new Date()): number {
  const day = calendarDay(receivedAt)
  if (!day) throw new RowWriteError('invalid', 'Укажите дату приёмки')
  const [y, m, d] = day.split('-').map(Number)
  const start = Date.UTC(y!, m! - 1, d!)
  const end = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate())
  return Math.max(0, Math.round((end - start) / 86_400_000))
}

/** Default freshness thresholds (inclusive max days for fresh / soon). Packaging has none. */
export const FLOWER_FRESHNESS_DEFAULTS = {
  flowerFreshMaxDays: 7,
  flowerSoonMaxDays: 14,
  greenFreshMaxDays: 5,
  greenSoonMaxDays: 10,
} as const

/** Freshness choice id from item type + age; packaging clears freshness. */
export function flowerFreshnessChoiceId(cfg: FlowerConfig, typeId: string | null | undefined, ageDays: number): string | null {
  if (!typeId || typeId === cfg.typePack) return null
  const flowerFresh = cfg.flowerFreshMaxDays ?? FLOWER_FRESHNESS_DEFAULTS.flowerFreshMaxDays
  const flowerSoon = cfg.flowerSoonMaxDays ?? FLOWER_FRESHNESS_DEFAULTS.flowerSoonMaxDays
  const greenFresh = cfg.greenFreshMaxDays ?? FLOWER_FRESHNESS_DEFAULTS.greenFreshMaxDays
  const greenSoon = cfg.greenSoonMaxDays ?? FLOWER_FRESHNESS_DEFAULTS.greenSoonMaxDays
  if (typeId === cfg.typeFlower) {
    if (ageDays <= flowerFresh) return cfg.freshnessFresh
    if (ageDays <= flowerSoon) return cfg.freshnessSoon
    return cfg.freshnessSpoil
  }
  if (typeId === cfg.typeGreen) {
    if (ageDays <= greenFresh) return cfg.freshnessFresh
    if (ageDays <= greenSoon) return cfg.freshnessSoon
    return cfg.freshnessSpoil
  }
  return null
}

/** Lines travel in the form as JSON `{ lines: [{ itemId, qty, price }] }`. */
export function parseFlowerLines(value: unknown): FlowerLineInput[] {
  let parsed: unknown = value
  if (typeof value === 'string') {
    const text = value.trim()
    if (!text) throw new RowWriteError('invalid', 'Добавьте хотя бы одну позицию')
    if (text.length > 200_000) throw new RowWriteError('invalid', 'Состав приёмки слишком большой')
    try { parsed = JSON.parse(text) } catch { throw new RowWriteError('invalid', 'Не удалось прочитать состав приёмки') }
  }
  const lines = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { lines?: unknown }).lines)
      ? (parsed as { lines: unknown[] }).lines
      : null
  if (!lines?.length) throw new RowWriteError('invalid', 'Добавьте хотя бы одну позицию')
  if (lines.length > 100) throw new RowWriteError('invalid', 'В приёмке не больше 100 позиций')
  return lines.map(line => {
    if (!line || typeof line !== 'object') throw new RowWriteError('invalid', 'Проверьте позиции приёмки')
    const itemId = typeof (line as { itemId?: unknown }).itemId === 'string' ? (line as { itemId: string }).itemId.trim() : ''
    const qty = Number((line as { qty?: unknown }).qty)
    const price = Number((line as { price?: unknown }).price)
    if (!itemId) throw new RowWriteError('invalid', 'Выберите позицию в каждой строке')
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1_000_000) throw new RowWriteError('invalid', 'Укажите целое количество от 1 до 1 000 000')
    if (!Number.isFinite(price) || price < 0 || price > 100_000_000) throw new RowWriteError('invalid', 'Укажите цену от 0 до 100 000 000')
    return { itemId, qty, price: money(price) }
  })
}

async function liveRows(write: RowTransaction, tableId: string, ids: string[]) {
  if (!ids.length) return []
  return write.tx.select().from(rows).where(and(eq(rows.tableId, tableId), inArray(rows.id, ids), isNull(rows.deletedAt)))
}

async function receiptNameFieldId(write: RowTransaction, receiptsTableId: string) {
  const [table] = await write.tx.select({ primaryFieldId: tables.primaryFieldId }).from(tables)
    .where(and(eq(tables.id, receiptsTableId), eq(tables.workspaceId, write.workspaceId)))
  if (!table?.primaryFieldId) throw new RowWriteError('invalid', 'В таблице приёмок нет названия')
  return table.primaryFieldId
}

async function itemBatchesFieldId(write: RowTransaction, cfg: FlowerConfig) {
  const fields = await mutationFields(write, cfg.itemsTableId)
  const found = fields.find(field => {
    if (field.type !== 'relation') return false
    const options = field.options as { tableId?: unknown }
    return typeof options.tableId === 'string' && options.tableId === cfg.batchesTableId
  })
  return found?.id ?? null
}

function shortItemLabel(name: string) {
  const text = name.trim() || 'Позиция'
  const head = text.split(/[;,]/u)[0]?.trim() || text
  return head.slice(0, 40)
}

/**
 * Multi-line flower receipt: one receipt row, a batch + Приход per line,
 * and item oldest/freshness/batches/cost updates.
 */
export async function createFlowerReceipt(write: RowTransaction, app: AppV2, actor: AppV2Actor, values: Record<string, AppV2Json>) {
  const cfg = flower(app)
  team(actor)

  const date = textOf(values[cfg.receiptDateFieldId], 'Дата', 80)
  if (!date) throw new RowWriteError('invalid', 'Укажите дату приёмки')
  if (!calendarDay(date)) throw new RowWriteError('invalid', 'Укажите дату приёмки')
  const supplier = textOf(values[cfg.receiptSupplierFieldId], 'Поставщик', 200)
  const note = textOf(values[cfg.receiptNoteFieldId], 'Комментарий')
  const lines = parseFlowerLines(values[cfg.receiptPayloadFieldId])
  const rawPayload = values[cfg.receiptPayloadFieldId]
  const payload: AppV2Json = typeof rawPayload === 'string' ? rawPayload : JSON.stringify({ lines })
  const checked: Record<string, AppV2Json> = {
    [cfg.receiptDateFieldId]: date,
    [cfg.receiptSupplierFieldId]: supplier,
    [cfg.receiptNoteFieldId]: note,
    [cfg.receiptPayloadFieldId]: payload,
  }
  const decision = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.receiptsTableId, values: checked })
  if (!decision.ok) throw new RowWriteError('denied', decision.error)

  const itemIds = [...new Set(lines.map(line => line.itemId))]
  const items = await liveRows(write, cfg.itemsTableId, itemIds)
  if (items.length !== itemIds.length) throw new RowWriteError('invalid', 'Позиция недоступна')
  const itemById = new Map(items.map(row => [row.id, row]))
  const total = money(lines.reduce((sum, line) => sum + line.qty * line.price, 0))
  const displayDate = formatPurchaseDate(date)
  const title = `Приёмка · ${displayDate}`.slice(0, 180)
  const nameFieldId = await receiptNameFieldId(write, cfg.receiptsTableId)
  const batchesFieldId = await itemBatchesFieldId(write, cfg)

  const receipt = await createRow(write, cfg.receiptsTableId, {
    [nameFieldId]: title,
    [cfg.receiptDateFieldId]: date,
    [cfg.receiptSupplierFieldId]: supplier,
    [cfg.receiptNoteFieldId]: note,
    [cfg.receiptPayloadFieldId]: payload,
    [cfg.receiptTotalFieldId]: total,
  }, actorKind(actor), { origin: 'runtime' })

  for (const line of lines) {
    const item = itemById.get(line.itemId)!
    const data = item.data as Record<string, unknown>
    const itemName = String(data[cfg.itemNameFieldId] ?? 'Позиция').trim() || 'Позиция'
    const batchName = `${shortItemLabel(itemName)} · ${displayDate.slice(0, 5)}`.slice(0, 200)
    const batch = await createRow(write, cfg.batchesTableId, {
      [cfg.batchNameFieldId]: batchName,
      [cfg.batchItemFieldId]: [line.itemId],
      [cfg.batchQtyFieldId]: line.qty,
      [cfg.batchRemainingFieldId]: line.qty,
      [cfg.batchPriceFieldId]: line.price,
      [cfg.batchReceivedAtFieldId]: date,
      [cfg.batchSupplierFieldId]: supplier,
      [cfg.batchNoteFieldId]: note,
    }, actorKind(actor), { origin: 'runtime' })

    await createRow(write, cfg.movementsTableId, {
      [cfg.movementNameFieldId]: `Приход · ${itemName}`.slice(0, 200),
      [cfg.movementKindFieldId]: cfg.typeReceipt,
      [cfg.movementItemFieldId]: [line.itemId],
      [cfg.movementBatchFieldId]: [batch.id],
      [cfg.movementQtyFieldId]: line.qty,
      [cfg.movementDateFieldId]: date,
      [cfg.movementNoteFieldId]: note,
    }, actorKind(actor), { origin: 'runtime' })

    const locked = await lockedRow(write, cfg.itemsTableId, line.itemId)
    if (!locked || locked.deletedAt) throw new RowWriteError('missing', 'Позиция недоступна')
    const current = locked.data as Record<string, unknown>
    const typeId = typeof current[cfg.itemTypeFieldId] === 'string' ? current[cfg.itemTypeFieldId] as string : null
    const oldestRaw = typeof current[cfg.itemOldestFieldId] === 'string' ? String(current[cfg.itemOldestFieldId]).trim() : ''
    const oldestDay = oldestRaw ? calendarDay(oldestRaw) : null
    const incomingDay = calendarDay(date)!
    const nextOldest = !oldestDay || incomingDay < oldestDay ? date : oldestRaw
    const age = flowerAgeDays(nextOldest)
    const freshness = flowerFreshnessChoiceId(cfg, typeId, age)
    const patch: Record<string, AppV2Json> = {
      [cfg.itemOldestFieldId]: nextOldest,
      [cfg.itemFreshnessFieldId]: freshness,
      [cfg.itemCostFieldId]: line.price,
    }
    if (batchesFieldId) {
      const previous = relationIds(current[batchesFieldId])
      patch[batchesFieldId] = [...previous, batch.id]
    }
    await updateRow(write, cfg.itemsTableId, line.itemId, patch, actorKind(actor))
    // Keep the in-memory map current for later lines of the same item.
    itemById.set(line.itemId, { ...locked, data: { ...current, ...patch } })
  }

  return { id: receipt.id }
}
