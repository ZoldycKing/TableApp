import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { consumeFlowerBatchesFifo, openFlowerBatchesForItem } from './flower-fifo'
import { lockedRow, RowWriteError, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Склад цветка не настроен')
  return app.flower
}

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Списание доступно сотруднику и владельцу')
  }
}

function requireWriteoff(cfg: FlowerConfig) {
  if (!cfg.typeWriteOff || !cfg.movementReasonFieldId || !cfg.movementCostFieldId || !cfg.movementAuthorFieldId) {
    throw new RowWriteError('denied', 'Списание не настроено')
  }
  return cfg as FlowerConfig & {
    typeWriteOff: string
    movementReasonFieldId: string
    movementCostFieldId: string
    movementAuthorFieldId: string
  }
}

function asNumber(raw: unknown) {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : NaN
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

function normalizeDate(raw: unknown): string {
  const text = String(raw ?? '').trim()
  const day = calendarDay(text)
  if (!day) throw new RowWriteError('invalid', 'Укажите дату списания')
  return day
}

function reasonChoiceId(cfg: FlowerConfig, raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) throw new RowWriteError('invalid', 'Выберите причину списания')
  if (value === cfg.reasonWilted || value === cfg.reasonDefect || value === cfg.reasonDisplay || value === cfg.reasonOther) return value
  throw new RowWriteError('invalid', 'Неизвестная причина списания')
}

function reasonLabel(cfg: FlowerConfig, reasonId: string) {
  if (reasonId === cfg.reasonWilted) return 'Увял'
  if (reasonId === cfg.reasonDefect) return 'Брак'
  if (reasonId === cfg.reasonDisplay) return 'Витрина'
  return 'Прочее'
}

export async function createFlowerWriteoff(write: RowTransaction, app: AppV2, actor: AppV2Actor, values: Record<string, AppV2Json>) {
  team(actor)
  const cfg = requireWriteoff(flower(app))

  const itemId = typeof values[cfg.movementItemFieldId] === 'string'
    ? values[cfg.movementItemFieldId] as string
    : Array.isArray(values[cfg.movementItemFieldId])
      ? String((values[cfg.movementItemFieldId] as unknown[])[0] ?? '')
      : ''
  if (!itemId) throw new RowWriteError('invalid', 'Выберите позицию')

  const qty = asNumber(values[cfg.movementQtyFieldId])
  if (!(qty > 0) || !Number.isInteger(qty)) throw new RowWriteError('invalid', 'Количество должно быть целым числом больше нуля')

  const date = normalizeDate(values[cfg.movementDateFieldId])
  const reasonId = reasonChoiceId(cfg, values[cfg.movementReasonFieldId])
  const note = String(values[cfg.movementNoteFieldId] ?? '').trim()
  if (reasonId === cfg.reasonOther && !note) {
    throw new RowWriteError('invalid', 'Для причины «Прочее» укажите комментарий')
  }

  const author = (actor.name || actor.email || 'Сотрудник').trim() || 'Сотрудник'
  const decision = authorizeAppV2Write(app, actor, {
    operation: 'create',
    tableId: cfg.movementsTableId,
    values: {
      [cfg.movementKindFieldId]: cfg.typeWriteOff,
      [cfg.movementItemFieldId]: [itemId],
      [cfg.movementQtyFieldId]: -qty,
      [cfg.movementDateFieldId]: date,
      [cfg.movementReasonFieldId]: reasonId,
      [cfg.movementNoteFieldId]: note,
      [cfg.movementNameFieldId]: 'Списание',
      [cfg.movementCostFieldId]: 0,
      [cfg.movementAuthorFieldId]: author,
      [cfg.movementBatchFieldId]: [],
    },
  })
  if (!decision.ok) throw new RowWriteError('denied', decision.error)

  const lockedItem = await lockedRow(write, cfg.itemsTableId, itemId)
  if (!lockedItem || lockedItem.deletedAt) throw new RowWriteError('missing', 'Позиция недоступна')
  const itemData = lockedItem.data as Record<string, unknown>
  const itemName = String(itemData[cfg.itemNameFieldId] ?? 'Позиция')
  const batches = await openFlowerBatchesForItem(write, cfg, itemId)
  const stock = batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[cfg.batchRemainingFieldId] || 0), 0)
  if (!Number.isFinite(stock) || qty > stock) {
    throw new RowWriteError('invalid', `Нельзя списать больше остатка (${Number.isFinite(stock) ? stock : 0} шт.)`)
  }

  const result = await consumeFlowerBatchesFifo(write, cfg, actor, {
    itemId,
    qty,
    kindChoiceId: cfg.typeWriteOff,
    movementName: `Списание · ${itemName}`,
    date,
    note,
    reasonChoiceId: reasonId,
    author,
  })

  return {
    id: result.movementIds[0]!,
    qty,
    cost: result.totalCost,
    reason: reasonLabel(cfg, reasonId),
  }
}

/** Sum of loss cost for write-off movements on a calendar day (YYYY-MM-DD). */
export async function flowerWriteoffDayLoss(write: RowTransaction, app: AppV2, day: string): Promise<number> {
  const cfg = flower(app)
  if (!cfg.movementCostFieldId || !cfg.typeWriteOff) return 0
  const all = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.movementsTableId), isNull(rows.deletedAt)))
  let sum = 0
  for (const row of all) {
    const data = row.data as Record<string, unknown>
    if (data[cfg.movementKindFieldId] !== cfg.typeWriteOff) continue
    const rowDay = calendarDay(String(data[cfg.movementDateFieldId] ?? ''))
    if (rowDay !== day) continue
    const cost = Number(data[cfg.movementCostFieldId])
    if (Number.isFinite(cost)) sum += cost
  }
  return Math.round(sum * 100) / 100
}
