import type { Field } from '@tableapp/schema'
import { formatCell } from '@/lib/format'
import type { TableRow } from '@/lib/table-store'

export type CurrencyTotal = {
  fieldId: string
  total: number
  label: string
}

export type CheckboxTotal = {
  fieldId: string
  checked: number
  total: number
  label: string
}

export type TableTotals = {
  rowCount: number
  rowLabel: string
  currencies: CurrencyTotal[]
  checkboxes: CheckboxTotal[]
  /** Compact mobile line: «5 записей · 1 794 000,50 ₽» */
  mobileLabel: string
}

function recordsWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) return 'записей'
  if (ones === 1) return 'запись'
  if (ones >= 2 && ones <= 4) return 'записи'
  return 'записей'
}

export function recordsLabel(count: number): string {
  return `${count} ${recordsWord(count)}`
}

export function currencyFields(fields: readonly Field[]): Field[] {
  return fields.filter(field => field.type === 'number' && field.options.format === 'currency')
}

/** Totals only when the visible columns include at least one currency field. */
export function tableTotals(
  rows: readonly TableRow[],
  fields: readonly Field[],
): TableTotals | null {
  const money = currencyFields(fields)
  if (!money.length) return null
  const currencies: CurrencyTotal[] = money.map(field => {
    let total = 0
    for (const row of rows) {
      const raw = row.data[field.id]
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (Number.isFinite(n)) total += n
    }
    return { fieldId: field.id, total, label: formatCell(field, total) }
  })
  const checkboxes: CheckboxTotal[] = fields
    .filter(field => field.type === 'checkbox')
    .map(field => {
      let checked = 0
      for (const row of rows) if (row.data[field.id] === true) checked += 1
      return {
        fieldId: field.id,
        checked,
        total: rows.length,
        label: `${checked} из ${rows.length}`,
      }
    })
  const rowCount = rows.length
  const rowLabel = recordsLabel(rowCount)
  const primary = currencies[0]?.label
  return {
    rowCount,
    rowLabel,
    currencies,
    checkboxes,
    mobileLabel: primary ? `${rowLabel} · ${primary}` : rowLabel,
  }
}

export function groupCurrencySum(
  rows: readonly TableRow[],
  fields: readonly Field[],
): string | null {
  const money = currencyFields(fields)
  if (!money.length) return null
  const field = money[0]!
  let total = 0
  for (const row of rows) {
    const raw = row.data[field.id]
    const n = typeof raw === 'number' ? raw : Number(raw)
    if (Number.isFinite(n)) total += n
  }
  return formatCell(field, total)
}
