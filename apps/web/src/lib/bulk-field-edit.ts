import { isComputed, type Field } from '@tableapp/schema'
import type { EditorCell } from '@/lib/table-editor-values'
import { parseEditorValue } from '@/lib/table-editor-values'

export const BULK_CONFIRM_THRESHOLD = 20
export const BULK_EDIT_MAX_FIELDS = 3

export type BulkFieldPatch = { fieldId: string; value: unknown }

export type BulkRowSnapshot = { id: string; data: Record<string, unknown> }

/** Fields that can be mass-edited from the bulk bar (visible, writable inputs). */
export function isBulkEditableField(field: Field): boolean {
  if (isComputed(field.type)) return false
  if (field.type === 'attachment' || field.type === 'image') return false
  return true
}

export function bulkEditableFields(fields: readonly Field[]): Field[] {
  return fields.filter(isBulkEditableField)
}

export function bulkConfirmThreshold(): number {
  if (typeof window !== 'undefined') {
    const raw = (window as Window & { __tableappBulkConfirmAt?: number }).__tableappBulkConfirmAt
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw
  }
  return BULK_CONFIRM_THRESHOLD
}

export function needsBulkConfirm(count: number, threshold = bulkConfirmThreshold()): boolean {
  return count > threshold
}

export function bulkConfirmTitle(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  const word = mod10 === 1 && mod100 !== 11
    ? 'запись'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)
      ? 'записи'
      : 'записей'
  return `Изменить ${count} ${word}?`
}

/** One EditorCell per selected row × patch, with previous values for undo. */
export function buildBulkEditCells(
  rows: readonly BulkRowSnapshot[],
  rowIds: readonly string[],
  fieldsById: ReadonlyMap<string, Field>,
  patches: readonly BulkFieldPatch[],
): { cells: EditorCell[]; error?: string } {
  const idSet = new Set(rowIds)
  const selected = rows.filter(row => idSet.has(row.id))
  if (!selected.length || !patches.length) return { cells: [] }

  const cells: EditorCell[] = []
  try {
    for (const row of selected) {
      for (const patch of patches) {
        const field = fieldsById.get(patch.fieldId)
        if (!field) throw new Error('Поле не найдено.')
        if (!isBulkEditableField(field)) throw new Error(`Поле «${field.name}» нельзя изменить массово.`)
        const value = parseEditorValue(field, patch.value)
        cells.push({
          rowId: row.id,
          fieldId: field.id,
          value,
          base: row.data[field.id] ?? null,
        })
      }
    }
  } catch (cause) {
    return { cells: [], error: cause instanceof Error ? cause.message : 'Проверьте значение.' }
  }
  return { cells }
}

export function invertBulkEditCells(cells: readonly EditorCell[]): EditorCell[] {
  return cells.map(cell => ({
    rowId: cell.rowId,
    fieldId: cell.fieldId,
    value: cell.base,
    base: cell.value,
  }))
}

export function bulkEditToastMessage(rowCount: number): string {
  if (rowCount === 1) return 'Изменена 1 запись'
  const mod10 = rowCount % 10
  const mod100 = rowCount % 100
  if (mod10 === 1 && mod100 !== 11) return `Изменена ${rowCount} запись`
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `Изменены ${rowCount} записи`
  return `Изменено ${rowCount} записей`
}

/** Filter/search active → «Выбрано N из M»; otherwise «Выбрано N строк(а/и)». */
export function formatBulkSelectionLabel(selected: number, matched: number | null | undefined, rowWord: string): string {
  if (matched != null) return `Выбрано ${selected} из ${matched}`
  return `Выбрано ${selected} ${rowWord}`
}
