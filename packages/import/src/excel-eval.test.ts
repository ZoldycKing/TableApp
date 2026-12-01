import { describe, expect, it } from 'vitest'
import {
  evaluateFormula,
  evaluatePending,
  expandRange,
  formatEvalNumber,
  normalizeAddress,
  parseAddress,
} from './excel-eval'

const sheet = (cells: Record<string, string | number | null>) => ({
  get(address: string) {
    const key = normalizeAddress(address)
    return key in cells ? cells[key]! : null
  },
})

describe('адреса', () => {
  it('нормализует доллары и регистр', () => {
    expect(normalizeAddress('$a$1')).toBe('A1')
    expect(parseAddress('AA10')).toEqual({ col: 27, row: 10 })
    expect(expandRange('A1', 'B2')).toEqual(['A1', 'B1', 'A2', 'B2'])
  })
})

describe('арифметика', () => {
  it('считает скобки и приоритет', () => {
    expect(evaluateFormula('=(1+2)*3', sheet({}))).toEqual({ ok: true, value: 9 })
    expect(evaluateFormula('=10/4', sheet({}))).toEqual({ ok: true, value: 2.5 })
  })

  it('деление на ноль — отказ, а не Infinity', () => {
    expect(evaluateFormula('=1/0', sheet({})).ok).toBe(false)
  })

  it('ссылки на ячейки того же листа', () => {
    expect(evaluateFormula('=A1+B1', sheet({ A1: 2, B1: 5 }))).toEqual({ ok: true, value: 7 })
  })
})

describe('функции', () => {
  it('SUM и русская СУММ с точкой с запятой', () => {
    expect(evaluateFormula('=SUM(A1:A3)', sheet({ A1: 1, A2: 2, A3: 3 }))).toEqual({ ok: true, value: 6 })
    expect(evaluateFormula('=СУММ(A1;A2;A3)', sheet({ A1: 1, A2: 2, A3: 3 }))).toEqual({ ok: true, value: 6 })
  })

  it('AVERAGE / СРЗНАЧ, MIN, MAX, COUNT / СЧЁТ, ROUND / ОКРУГЛ', () => {
    const values = sheet({ A1: 2, A2: 4, A3: 6 })
    expect(evaluateFormula('=AVERAGE(A1:A3)', values)).toEqual({ ok: true, value: 4 })
    expect(evaluateFormula('=СРЗНАЧ(A1:A3)', values)).toEqual({ ok: true, value: 4 })
    expect(evaluateFormula('=MIN(A1:A3)', values)).toEqual({ ok: true, value: 2 })
    expect(evaluateFormula('=MAX(A1:A3)', values)).toEqual({ ok: true, value: 6 })
    expect(evaluateFormula('=COUNT(A1:A3)', values)).toEqual({ ok: true, value: 3 })
    expect(evaluateFormula('=СЧЁТ(A1:A3)', values)).toEqual({ ok: true, value: 3 })
    expect(evaluateFormula('=ROUND(2.56;1)', sheet({}))).toEqual({ ok: true, value: 2.6 })
    expect(evaluateFormula('=ОКРУГЛ(2.56,1)', sheet({}))).toEqual({ ok: true, value: 2.6 })
  })

  it('чужая функция и ссылка на другой лист — отказ', () => {
    expect(evaluateFormula('=VLOOKUP(A1,B:C,2,FALSE)', sheet({ A1: 1 })).ok).toBe(false)
    expect(evaluateFormula('=SUM(Продажи!E2:E4)', sheet({})).ok).toBe(false)
  })
})

describe('циклы и пачка', () => {
  it('ловляет циклические ссылки', () => {
    const cells: Record<string, string | number | null> = {
      A1: '=B1',
      B1: '=A1',
    }
    const view = {
      get(address: string) {
        return cells[normalizeAddress(address)] ?? null
      },
    }
    expect(evaluateFormula('=B1', view, new Set(['A1'])).ok).toBe(false)
    expect(evaluatePending(
      [
        { address: 'A1', formula: '=B1+1' },
        { address: 'B1', formula: '=A1+1' },
      ],
      sheet({}),
    ).A1?.ok).toBe(false)
  })

  it('считает зависимые формулы по порядку', () => {
    const results = evaluatePending(
      [
        { address: 'C1', formula: '=A1+B1' },
        { address: 'D1', formula: '=C1*2' },
      ],
      sheet({ A1: 3, B1: 4 }),
    )
    expect(results.C1).toEqual({ ok: true, value: 7 })
    expect(results.D1).toEqual({ ok: true, value: 14 })
    expect(formatEvalNumber(14)).toBe('14')
  })
})
