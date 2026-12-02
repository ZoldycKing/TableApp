import { describe, expect, it } from 'vitest'
import type { Field } from '@tableapp/schema'
import {
  BULK_CONFIRM_THRESHOLD,
  buildBulkEditCells,
  bulkConfirmTitle,
  bulkEditToastMessage,
  formatBulkSelectionLabel,
  invertBulkEditCells,
  isBulkEditableField,
  needsBulkConfirm,
} from './bulk-field-edit'

const textField = {
  id: 'f_name',
  name: 'Клиент',
  type: 'text',
  options: {},
} as Field

const formulaField = {
  id: 'f_formula',
  name: 'Итог',
  type: 'formula',
  options: { expression: '1' },
} as Field

const moneyField = {
  id: 'f_sum',
  name: 'Сумма',
  type: 'number',
  options: { format: 'currency', precision: 2 },
} as Field

const rows = [
  { id: 'r1', data: { f_name: 'А', f_sum: 10 } },
  { id: 'r2', data: { f_name: 'Б', f_sum: 20 } },
  { id: 'r3', data: { f_name: 'В', f_sum: 30 } },
]

describe('bulk field edit', () => {
  it('skips computed and attachment fields', () => {
    expect(isBulkEditableField(textField)).toBe(true)
    expect(isBulkEditableField(formulaField)).toBe(false)
  })

  it('builds one batch of cells for selected rows and patches', () => {
    const fields = new Map<string, Field>([[textField.id, textField], [moneyField.id, moneyField]])
    const { cells, error } = buildBulkEditCells(rows, ['r1', 'r3'], fields, [
      { fieldId: 'f_name', value: 'Новый' },
      { fieldId: 'f_sum', value: 99 },
    ])
    expect(error).toBeUndefined()
    expect(cells).toHaveLength(4)
    expect(cells.filter(cell => cell.rowId === 'r1')).toEqual([
      { rowId: 'r1', fieldId: 'f_name', value: 'Новый', base: 'А' },
      { rowId: 'r1', fieldId: 'f_sum', value: 99, base: 10 },
    ])
  })

  it('inverts cells for a single undo batch', () => {
    const { cells } = buildBulkEditCells(rows, ['r2'], new Map([[textField.id, textField]]), [
      { fieldId: 'f_name', value: 'X' },
    ])
    expect(invertBulkEditCells(cells)).toEqual([
      { rowId: 'r2', fieldId: 'f_name', value: 'Б', base: 'X' },
    ])
  })

  it('requires confirm above the threshold', () => {
    expect(needsBulkConfirm(BULK_CONFIRM_THRESHOLD)).toBe(false)
    expect(needsBulkConfirm(BULK_CONFIRM_THRESHOLD + 1)).toBe(true)
    expect(bulkConfirmTitle(37)).toBe('Изменить 37 записей?')
    expect(bulkConfirmTitle(2)).toBe('Изменить 2 записи?')
  })

  it('formats selection and toast copy', () => {
    expect(formatBulkSelectionLabel(2, null, 'строки')).toBe('Выбрано 2 строки')
    expect(formatBulkSelectionLabel(2, 40, 'строки')).toBe('Выбрано 2 из 40')
    expect(bulkEditToastMessage(1)).toBe('Изменена 1 запись')
    expect(bulkEditToastMessage(2)).toBe('Изменены 2 записи')
    expect(bulkEditToastMessage(5)).toBe('Изменено 5 записей')
  })

  it('applies only to the selected filtered subset', () => {
    const filteredIds = ['r1', 'r2']
    const { cells } = buildBulkEditCells(rows, filteredIds, new Map([[textField.id, textField]]), [
      { fieldId: 'f_name', value: 'F' },
    ])
    expect(cells.map(cell => cell.rowId)).toEqual(['r1', 'r2'])
  })
})
