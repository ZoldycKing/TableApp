import { describe, expect, it } from 'vitest'
import {
  applyImportFixes,
  computePendingFormulas,
  defaultFixes,
  formulaFixStatus,
  MAX_CELL_FIXES,
} from './apply-fixes'

const pending = [
  { address: 'B2', formula: 'A2+1', row: 2, col: 2 },
  { address: 'B3', formula: 'A3*2', row: 3, col: 2 },
]

const errors = [
  { address: 'C2', error: '#DIV/0!', formula: 'B2/0', row: 2, col: 3 },
]

const grid = [
  ['Имя', 'Итог', 'Доля'],
  ['Март', '', '#DIV/0!'],
  ['Апрель', '', ''],
]

describe('вычисление правок', () => {
  it('считает простые формулы и не затирает ручной ввод', () => {
    const computed = computePendingFormulas(
      [
        ['Имя', 'Итог'],
        ['x', ''],
        ['y', ''],
      ],
      [
        { address: 'B2', formula: '10+5', row: 2, col: 2 },
        { address: 'B3', formula: 'B2*2', row: 3, col: 2 },
      ],
      { B2: '99' },
    )
    expect(computed.values.B2).toBe('99')
    expect(computed.values.B3).toBe('198')
  })
})

describe('применение правок', () => {
  it('подставляет посчитанные формулы и ошибки по политике', () => {
    const fixed = applyImportFixes({
      grid,
      pendingFormulas: pending,
      errorCells: errors,
      fixes: {
        formulaValues: { B2: '11', B3: '20' },
        errorPolicy: 'zero',
        errorValues: {},
      },
    })
    expect(fixed.ok).toBe(true)
    if (!fixed.ok) return
    expect(fixed.grid[1]).toEqual(['Март', '11', '0'])
    expect(fixed.grid[2]).toEqual(['Апрель', '20', ''])
  })

  it('оставляет ошибку текстом или чинит вручную', () => {
    const asText = applyImportFixes({
      grid,
      pendingFormulas: [],
      errorCells: errors,
      fixes: { ...defaultFixes(), errorPolicy: 'text' },
    })
    expect(asText.ok && asText.grid[1]![2]).toBe('#DIV/0!')

    const manual = applyImportFixes({
      grid,
      pendingFormulas: [],
      errorCells: errors,
      fixes: { formulaValues: {}, errorPolicy: 'manual', errorValues: { C2: '0.5' } },
    })
    expect(manual.ok && manual.grid[1]![2]).toBe('0.5')
  })

  it('отказывает при лишних правках и сверх лимита', () => {
    expect(
      applyImportFixes({
        grid,
        pendingFormulas: pending,
        errorCells: [],
        fixes: { formulaValues: { Z9: '1' }, errorPolicy: 'blank', errorValues: {} },
      }).ok,
    ).toBe(false)

    const many: Record<string, string> = {}
    for (let i = 0; i < MAX_CELL_FIXES + 1; i += 1) many[`A${i + 1}`] = '1'
    expect(
      applyImportFixes({
        grid,
        pendingFormulas: Object.keys(many).map((address, index) => ({
          address,
          formula: '1',
          row: index + 1,
          col: 1,
        })),
        errorCells: [],
        fixes: { formulaValues: many, errorPolicy: 'blank', errorValues: {} },
      }).ok,
    ).toBe(false)
  })

  it('считает статус исправлений', () => {
    expect(formulaFixStatus(pending, { B2: '1' })).toEqual({ fixed: 1, total: 2 })
    expect(formulaFixStatus(pending, { B2: '1', B3: '2' })).toEqual({ fixed: 2, total: 2 })
  })
})
