import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import {
  selectedCellsLabel,
  selectionCurrencyStats,
  selectionStatusCopyText,
  selectionStatusText,
} from './grid-selection-summary'

const amount = {
  id: 'amount',
  tableId: 't',
  name: 'Сумма',
  type: 'number',
  options: normalizeFieldOptions('number', { format: 'currency', precision: 2, currency: 'RUB' }),
  description: null,
  position: 'a0',
} as Field

const name = {
  id: 'name',
  tableId: 't',
  name: 'Клиент',
  type: 'text',
  options: normalizeFieldOptions('text', {}),
  description: null,
  position: 'a1',
} as Field

const rows = [
  { id: 'r1', position: 'a0', data: { amount: 1_250_000.5, name: 'А' } },
  { id: 'r2', position: 'a1', data: { amount: 89_000, name: 'Б' } },
]

describe('grid selection summary', () => {
  it('labels a multi-cell range and sums currency with average', () => {
    expect(selectedCellsLabel(6)).toBe('Выделено 6 ячеек')
    const stats = selectionCurrencyStats(rows, [amount, name], { top: 0, bottom: 1, left: 0, right: 0 })
    expect(stats?.total).toBe(1_339_000.5)
    expect(stats?.average).toBe(669_500.25)
    expect(selectionStatusText(2, stats)).toContain('Выделено 2 ячейки')
    expect(selectionStatusText(2, stats)).toContain('Сумма:')
    expect(selectionStatusText(2, stats)).toContain('Среднее:')
    expect(selectionStatusCopyText(2, stats)).toMatch(/₽/)
  })

  it('skips non-currency selections', () => {
    expect(selectionCurrencyStats(rows, [amount, name], { top: 0, bottom: 1, left: 1, right: 1 })).toBeNull()
    expect(selectionStatusText(1, null)).toBe('')
  })
})
