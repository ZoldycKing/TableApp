import type { Field } from '@tableapp/schema'
import { formatCell } from '@/lib/format'
import type { TableRow } from '@/lib/table-store'

export type GridBounds = { top: number; bottom: number; left: number; right: number }

function cellsWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) return 'ячеек'
  if (ones === 1) return 'ячейка'
  if (ones >= 2 && ones <= 4) return 'ячейки'
  return 'ячеек'
}

/** «Выделено 6 ячеек» — status strip under a multi-cell range. */
export function selectedCellsLabel(count: number): string {
  return `Выделено ${count} ${cellsWord(count)}`
}

/**
 * Sum of currency columns inside the selection (Sheets-style).
 * Returns null when no currency field is selected or values are empty.
 */
export function selectionCurrencySum(
  rows: readonly TableRow[],
  fields: readonly Field[],
  bounds: GridBounds,
): { total: number; label: string } | null {
  if (bounds.top < 0 || bounds.left < 0) return null
  let total = 0
  let found = false
  for (let c = bounds.left; c <= bounds.right; c++) {
    const field = fields[c]
    if (!field || field.type !== 'number' || field.options.format !== 'currency') continue
    for (let r = bounds.top; r <= bounds.bottom; r++) {
      const row = rows[r]
      if (!row) continue
      const raw = row.data[field.id]
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(n)) continue
      total += n
      found = true
    }
  }
  if (!found) return null
  const sample = fields.slice(bounds.left, bounds.right + 1).find(
    field => field.type === 'number' && field.options.format === 'currency',
  )
  const label = sample ? formatCell(sample, total) : String(total)
  return { total, label }
}

export function selectionStatusText(
  count: number,
  sum: { label: string } | null,
): string {
  if (count <= 1) return ''
  const base = selectedCellsLabel(count)
  return sum ? `${base} · Сумма: ${sum.label}` : base
}
