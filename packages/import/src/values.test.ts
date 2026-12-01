import { describe, expect, it } from 'vitest'
import {
  applyValueFixes,
  detectValues,
  formatDateValue,
  formatNumberValue,
  formatPhone,
  openValueCount,
  problemCellsForGrid,
  recommendedValueFixes,
  valueIssueAction,
  valueIssueText,
} from './values'

const grid = [
  ['Имя', 'Дата', 'Сумма', 'Телефон', 'Примечание', 'Код'],
  ['Анна', '2024-11-24', '1 200 ₽', '8 (999) 123-45-67', '  ок  ', '42'],
  ['Борис', '24/11/2024', '3,50', '+7-900-111-22-33', 'текст', 'abc'],
  ['Анна', '2024-11-24', '1 200 ₽', '8 (999) 123-45-67', '  ок  ', '42'], // дубль
  ['Кира', '24.11.2024', '#REF!', '9001112233', 'норма', '7'],
  ['Дина', '11/24/2024', '$99', '8 900 111 22 33', 'ещё', '#N/A'],
]

describe('detectValues · каталог C', () => {
  it('даты в разных форматах', () => {
    const issues = detectValues(grid)
    const dates = issues.find((issue) => issue.kind === 'dates')
    expect(dates?.kind).toBe('dates')
    if (dates?.kind !== 'dates') throw new Error('ожидали dates')
    expect(dates.columnName).toBe('Дата')
    expect(dates.count).toBeGreaterThanOrEqual(3)
    expect(valueIssueAction(dates)).toBe('Привести даты к 24.11.2026')
  })

  it('числа с пробелами, запятой и валютой', () => {
    const issues = detectValues(grid)
    const numbers = issues.find((issue) => issue.kind === 'numbers')
    expect(numbers?.kind).toBe('numbers')
    if (numbers?.kind !== 'numbers') throw new Error('ожидали numbers')
    expect(numbers.columnName).toBe('Сумма')
    expect(numbers.sample.some((item) => item.includes('₽') || item.includes(','))).toBe(true)
  })

  it('телефоны', () => {
    const issues = detectValues(grid)
    const phones = issues.find((issue) => issue.kind === 'phones')
    expect(phones?.kind).toBe('phones')
    if (phones?.kind !== 'phones') throw new Error('ожидали phones')
    expect(phones.count).toBeGreaterThanOrEqual(2)
  })

  it('лишние пробелы', () => {
    const issues = detectValues(grid)
    const spaces = issues.find((issue) => issue.kind === 'whitespace')
    expect(spaces?.kind).toBe('whitespace')
    if (spaces?.kind !== 'whitespace') throw new Error('ожидали whitespace')
    expect(spaces.columnName).toBe('Примечание')
  })

  it('смешанные типы в колонке', () => {
    const issues = detectValues(grid)
    const mixed = issues.find((issue) => issue.kind === 'mixed_types' && issue.columnName === 'Код')
    expect(mixed?.kind).toBe('mixed_types')
    if (mixed?.kind !== 'mixed_types') throw new Error('ожидали mixed_types')
    expect(mixed.types.length).toBeGreaterThanOrEqual(2)
  })

  it('ошибки формул #REF! / #N/A', () => {
    const issues = detectValues(grid)
    const errors = issues.find((issue) => issue.kind === 'formula_errors')
    expect(errors?.kind).toBe('formula_errors')
    if (errors?.kind !== 'formula_errors') throw new Error('ожидали formula_errors')
    expect(errors.count).toBeGreaterThanOrEqual(2)
    expect(errors.sample.join(' ')).toMatch(/REF|N\/A/i)
  })

  it('дубли строк', () => {
    const issues = detectValues(grid)
    const dupes = issues.find((issue) => issue.kind === 'duplicate_rows')
    expect(dupes?.kind).toBe('duplicate_rows')
    if (dupes?.kind !== 'duplicate_rows') throw new Error('ожидали duplicate_rows')
    expect(dupes.count).toBe(1)
  })
})

describe('applyValueFixes · каталог C', () => {
  it('нормализует даты к ДД.ММ.ГГГГ', () => {
    expect(formatDateValue('2024-11-24')).toBe('24.11.2024')
    expect(formatDateValue('24/11/2024')).toBe('24.11.2024')
    const issues = detectValues(grid)
    const fixes = recommendedValueFixes(issues.filter((issue) => issue.kind === 'dates'))
    const next = applyValueFixes(grid, issues, fixes)
    expect(next[1]![1]).toBe('24.11.2024')
    expect(next[2]![1]).toBe('24.11.2024')
  })

  it('чистит числа и телефоны, убирает пробелы и дубли', () => {
    expect(formatNumberValue('1 200 ₽')).toBe('1200')
    expect(formatNumberValue('3,50')).toBe('3.5')
    expect(formatPhone('8 (999) 123-45-67')).toBe('+7 999 123-45-67')

    const issues = detectValues(grid)
    const fixes = recommendedValueFixes(issues)
    const next = applyValueFixes(grid, issues, fixes)
    expect(next[1]![2]).toBe('1200')
    expect(next[1]![3]).toBe('+7 999 123-45-67')
    expect(next[1]![4]).toBe('ок')
    // дубль убран
    expect(next.filter((row) => row[0] === 'Анна').length).toBe(1)
    // ошибки очищены
    expect(next.some((row) => row.some((cell) => /#REF|#N\/A/i.test(cell)))).toBe(false)
    expect(openValueCount(detectValues(next), fixes)).toBe(0)
  })

  it('ручная правка ячейки перекрывает нормализацию', () => {
    const issues = detectValues([['A'], ['2024-01-02']])
    const next = applyValueFixes(
      [['A'], ['2024-01-02']],
      issues,
      { normalizeDates: true, resolved: { dates: true }, cellEdits: { '1:0': 'вручную' } },
    )
    expect(next[1]![0]).toBe('вручную')
  })

  it('подсвечивает проблемные ячейки', () => {
    const issues = detectValues(grid)
    const keys = problemCellsForGrid(issues, { resolved: {} }, grid[0]!.length)
    expect(keys.has('1:1')).toBe(true) // дата
    expect(keys.has('4:2') || keys.has('4:5') || [...keys].some((key) => key.startsWith('4:'))).toBe(true)
  })

  it('тексты действий на русском', () => {
    const issues = detectValues(grid)
    for (const issue of issues) {
      expect(valueIssueText(issue).length).toBeGreaterThan(5)
      expect(valueIssueAction(issue).length).toBeGreaterThan(3)
    }
  })
})
