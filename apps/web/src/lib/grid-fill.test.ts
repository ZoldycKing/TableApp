import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { filledCellsToast, planFillDown } from './grid-fill'

const name = {
  id: 'name',
  tableId: 't',
  name: 'Клиент',
  type: 'text',
  options: normalizeFieldOptions('text', {}),
  description: null,
  position: 'a0',
} as Field

const amount = {
  id: 'amount',
  tableId: 't',
  name: 'Сумма',
  type: 'number',
  options: normalizeFieldOptions('number', { format: 'currency', precision: 2 }),
  description: null,
  position: 'a1',
} as Field

const rows = [
  { id: 'r1', position: 'a0', data: { name: 'Альфа', amount: 10 } },
  { id: 'r2', position: 'a1', data: { name: 'Бета', amount: 20 } },
  { id: 'r3', position: 'a2', data: { name: 'Гамма', amount: 30 } },
]

describe('grid fill', () => {
  it('copies the top row down without progressions', () => {
    const cells = planFillDown(rows, [name, amount], { top: 0, bottom: 0, left: 0, right: 1 }, 2)
    expect(cells).toEqual([
      { rowId: 'r2', fieldId: 'name', value: 'Альфа', base: 'Бета' },
      { rowId: 'r2', fieldId: 'amount', value: 10, base: 20 },
      { rowId: 'r3', fieldId: 'name', value: 'Альфа', base: 'Гамма' },
      { rowId: 'r3', fieldId: 'amount', value: 10, base: 30 },
    ])
  })

  it('Ctrl+D fills inside the selection from the top cell', () => {
    const cells = planFillDown(rows, [name], { top: 0, bottom: 2, left: 0, right: 0 }, 2)
    expect(cells.map(cell => cell.rowId)).toEqual(['r2', 'r3'])
    expect(cells.every(cell => cell.value === 'Альфа')).toBe(true)
  })

  it('formats the fill toast', () => {
    expect(filledCellsToast(3)).toBe('Заполнено 3 ячейки')
  })
})
