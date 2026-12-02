import { isComputed, type Field } from '@tableapp/schema'
import type { EditorCell } from '@/lib/table-editor-values'
import type { TableRow } from '@/lib/table-store'
import type { GridBounds } from '@/lib/grid-selection-summary'

function cellsWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) return 'ячеек'
  if (ones === 1) return 'ячейка'
  if (ones >= 2 && ones <= 4) return 'ячейки'
  return 'ячеек'
}

/** Toast after fill-handle / Ctrl+D. */
export function filledCellsToast(count: number): string {
  return `Заполнено ${count} ${cellsWord(count)}`
}

/**
 * Copy values from the top row of `source` into rows below through `targetBottom`
 * (inclusive). Dates/numbers are copied as-is — no progressions.
 * Ctrl+D uses targetBottom = source.bottom (fill inside the selection).
 */
export function planFillDown(
  rows: readonly TableRow[],
  fields: readonly Field[],
  source: GridBounds,
  targetBottom: number,
): EditorCell[] {
  if (source.top < 0 || source.left < 0) return []
  const end = Math.min(Math.max(targetBottom, source.bottom), rows.length - 1)
  if (end <= source.top) return []
  const cells: EditorCell[] = []
  for (let r = source.top + 1; r <= end; r++) {
    const target = rows[r]
    if (!target) continue
    for (let c = source.left; c <= source.right; c++) {
      const field = fields[c]
      const sourceRow = rows[source.top]
      if (!field || !sourceRow || isComputed(field.type)) continue
      const next = sourceRow.data[field.id] ?? (field.type === 'checkbox' ? false : field.type === 'relation' || field.type === 'multi_select' || field.type === 'member' ? [] : null)
      const base = target.data[field.id] ?? null
      if (Object.is(next, base)) continue
      cells.push({ rowId: target.id, fieldId: field.id, value: next, base })
    }
  }
  return cells
}
