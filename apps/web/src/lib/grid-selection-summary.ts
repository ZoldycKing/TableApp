import type { Field } from '@tableapp/schema'
import { formatCell } from '@/lib/format'
import type { TableRow } from '@/lib/table-store'

export type GridBounds = { top: number; bottom: number; left: number; right: number }

export type SelectionCurrencyStats = {
  total: number
  average: number
  count: number
  sumLabel: string
  averageLabel: string
}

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
 * Sum + average of currency columns inside the selection (Sheets-style).
 * Returns null when no currency field is selected or values are empty.
 */
export function selectionCurrencyStats(
  rows: readonly TableRow[],
  fields: readonly Field[],
  bounds: GridBounds,
): SelectionCurrencyStats | null {
  if (bounds.top < 0 || bounds.left < 0) return null
  let total = 0
  let count = 0
  let sample: Field | undefined
  for (let c = bounds.left; c <= bounds.right; c++) {
    const field = fields[c]
    if (!field || field.type !== 'number' || field.options.format !== 'currency') continue
    sample ??= field
    for (let r = bounds.top; r <= bounds.bottom; r++) {
      const row = rows[r]
      if (!row) continue
      const raw = row.data[field.id]
      const n = typeof raw === 'number' ? raw : Number(raw)
      if (!Number.isFinite(n)) continue
      total += n
      count += 1
    }
  }
  if (!count || !sample) return null
  const average = total / count
  return {
    total,
    average,
    count,
    sumLabel: formatCell(sample, total),
    averageLabel: formatCell(sample, average),
  }
}

/** @deprecated prefer selectionCurrencyStats */
export function selectionCurrencySum(
  rows: readonly TableRow[],
  fields: readonly Field[],
  bounds: GridBounds,
): { total: number; label: string } | null {
  const stats = selectionCurrencyStats(rows, fields, bounds)
  return stats ? { total: stats.total, label: stats.sumLabel } : null
}

export function selectionStatusText(
  count: number,
  stats: SelectionCurrencyStats | null,
): string {
  if (count <= 1) return ''
  const base = selectedCellsLabel(count)
  if (!stats) return base
  return `${base} · Сумма: ${stats.sumLabel} · Среднее: ${stats.averageLabel}`
}

/** Plain text copied when the user clicks the status strip. */
export function selectionStatusCopyText(
  count: number,
  stats: SelectionCurrencyStats | null,
): string {
  return selectionStatusText(count, stats)
}
