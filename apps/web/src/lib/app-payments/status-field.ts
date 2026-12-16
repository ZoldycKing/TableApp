import { db, fields as fieldsTable, rows } from '@tableapp/db'
import {
  APP_PAYMENT_ROW_STATUS_ALIASES,
  APP_PAYMENT_ROW_STATUS_LABELS,
  APP_PAYMENT_STATUS_FIELD_NAME,
  newId,
  type AppPaymentRowStatus,
} from '@tableapp/schema'
import { and, eq, isNull } from 'drizzle-orm'
import type { Transaction } from '@/lib/db-transaction'

const CHOICE_IDS: Record<AppPaymentRowStatus, string> = {
  pending: 'sel_pay_pending',
  prepaid: 'sel_pay_prepaid',
  paid: 'sel_pay_paid',
  canceled: 'sel_pay_canceled',
  refunded: 'sel_pay_refunded',
}

/** Старый id из C1. */
const LEGACY_UNPAID_ID = 'sel_pay_unpaid'

function choiceColor(status: AppPaymentRowStatus): string {
  if (status === 'paid') return 'green'
  if (status === 'refunded' || status === 'canceled') return 'red'
  if (status === 'prepaid' || status === 'pending') return 'yellow'
  return 'gray'
}

/**
 * Пишет статус оплаты в поле «Оплата» записи, если такое поле есть
 * (single_select с подходящими вариантами или любое single_select с этим именем).
 */
export async function writePaymentStatusToRow(input: {
  workspaceId: string
  tableId: string
  rowId: string
  status: AppPaymentRowStatus
  connection?: Transaction | typeof db
}): Promise<void> {
  const connection = input.connection ?? db
  const fieldRows = await connection
    .select()
    .from(fieldsTable)
    .where(eq(fieldsTable.tableId, input.tableId))
  const field = fieldRows.find(
    item => item.name.trim().toLocaleLowerCase('ru-RU') === APP_PAYMENT_STATUS_FIELD_NAME.toLocaleLowerCase('ru-RU'),
  )
  if (!field || field.type !== 'single_select') return

  const options = (field.options ?? {}) as { choices?: { id: string; name: string }[] }
  const choices = Array.isArray(options.choices) ? options.choices : []
  const label = APP_PAYMENT_ROW_STATUS_LABELS[input.status]
  let choiceId = choices.find(choice => choice.name === label)?.id
    ?? choices.find(choice => choice.id === CHOICE_IDS[input.status])?.id
    ?? null
  if (!choiceId && input.status === 'canceled') {
    choiceId = choices.find(choice => choice.id === LEGACY_UNPAID_ID)?.id
      ?? choices.find(choice => choice.name === 'Не оплачено')?.id
      ?? null
  }
  if (!choiceId) {
    // Нет подходящего варианта — не ломаем чужое поле.
    return
  }

  const [row] = await connection
    .select()
    .from(rows)
    .where(and(eq(rows.id, input.rowId), eq(rows.tableId, input.tableId), isNull(rows.deletedAt)))
    .limit(1)
  if (!row) return
  const data = { ...(row.data as Record<string, unknown>), [field.id]: choiceId }
  await connection
    .update(rows)
    .set({ data, updatedAt: new Date() })
    .where(and(eq(rows.id, input.rowId), eq(rows.tableId, input.tableId)))
}

/** Для тестов и подготовки таблицы: создать поле «Оплата», если его ещё нет. */
export async function ensurePaymentStatusField(tableId: string, connection: Transaction | typeof db = db): Promise<string> {
  const existing = await connection.select().from(fieldsTable).where(eq(fieldsTable.tableId, tableId))
  const found = existing.find(
    item => item.name.trim().toLocaleLowerCase('ru-RU') === APP_PAYMENT_STATUS_FIELD_NAME.toLocaleLowerCase('ru-RU'),
  )
  if (found) return found.id
  const id = newId('field')
  const choices = (Object.keys(APP_PAYMENT_ROW_STATUS_LABELS) as AppPaymentRowStatus[]).map(status => ({
    id: CHOICE_IDS[status],
    name: APP_PAYMENT_ROW_STATUS_LABELS[status],
    color: choiceColor(status),
  }))
  await connection.insert(fieldsTable).values({
    id,
    tableId,
    name: APP_PAYMENT_STATUS_FIELD_NAME,
    type: 'single_select',
    position: `z${String(existing.length).padStart(3, '0')}`,
    options: { choices },
  })
  return id
}

export function normalizeRowPaymentStatus(raw: string | null | undefined): AppPaymentRowStatus | null {
  if (!raw) return null
  if (raw in APP_PAYMENT_ROW_STATUS_LABELS) return raw as AppPaymentRowStatus
  return APP_PAYMENT_ROW_STATUS_ALIASES[raw] ?? null
}
