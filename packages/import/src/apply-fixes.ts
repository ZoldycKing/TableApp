/**
 * Правки импорта: формулы без значения и ошибки вычисления.
 *
 * Исходный файл не меняется. Правки живут в состоянии экрана и ещё раз
 * применяются на сервере при сохранении: клиенту нельзя верить на слово.
 */

import {
  evaluatePending,
  formatEvalNumber,
  normalizeAddress,
  parseAddress,
  type EvalResult,
} from './excel-eval'

/** Сколько ячеек можно поправить за один лист. Иначе это уже правка книги. */
export const MAX_CELL_FIXES = 500

export type ErrorPolicy = 'blank' | 'zero' | 'text' | 'manual'

export type PendingFormulaCell = {
  address: string
  formula: string
  /** Строка Excel с единицы. */
  row: number
  /** Столбец Excel с единицы. */
  col: number
}

export type ErrorCell = {
  address: string
  error: string
  formula: string
  row: number
  col: number
}

export type ImportFixes = {
  /** Адрес → введённое или посчитанное значение для формул без результата. */
  formulaValues: Record<string, string>
  errorPolicy: ErrorPolicy
  /** Адрес → значение при политике «Исправить вручную». */
  errorValues: Record<string, string>
}

export const defaultFixes = (): ImportFixes => ({
  formulaValues: {},
  errorPolicy: 'blank',
  errorValues: {},
})

export type ApplyFixesInput = {
  grid: readonly (readonly string[])[]
  pendingFormulas: readonly PendingFormulaCell[]
  errorCells: readonly ErrorCell[]
  fixes: ImportFixes
}

export type ApplyFixesResult =
  | { ok: true; grid: string[][]; applied: number }
  | { ok: false; error: string }

function cellAt(grid: string[][], row: number, col: number): string {
  return grid[row - 1]?.[col - 1] ?? ''
}

function writeCell(grid: string[][], row: number, col: number, value: string) {
  while (grid.length < row) grid.push([])
  const line = grid[row - 1]!
  while (line.length < col) line.push('')
  line[col - 1] = value
}

function countFixes(fixes: ImportFixes): number {
  return Object.keys(fixes.formulaValues).length + Object.keys(fixes.errorValues).length
}

/**
 * Применить правки к решётке листа.
 *
 * Формулы без значения заменяются на введённые/посчитанные. Ошибки — по
 * выбранной политике. Число правок ограничено: это импорт, а не редактор.
 */
export function applyImportFixes(input: ApplyFixesInput): ApplyFixesResult {
  const pending = input.pendingFormulas
  const errors = input.errorCells
  const fixes = input.fixes

  if (countFixes(fixes) > MAX_CELL_FIXES) {
    return { ok: false, error: `Слишком много правок: больше ${MAX_CELL_FIXES}. Разберите лист в Excel.` }
  }

  for (const address of Object.keys(fixes.formulaValues)) {
    if (!pending.some((cell) => normalizeAddress(cell.address) === normalizeAddress(address))) {
      return { ok: false, error: `Правка для неизвестной ячейки ${address}.` }
    }
  }
  for (const address of Object.keys(fixes.errorValues)) {
    if (!errors.some((cell) => normalizeAddress(cell.address) === normalizeAddress(address))) {
      return { ok: false, error: `Правка для неизвестной ячейки ${address}.` }
    }
  }

  const grid = input.grid.map((row) => [...row])
  let applied = 0

  for (const cell of pending) {
    const key = normalizeAddress(cell.address)
    if (!(key in fixes.formulaValues) && !(cell.address in fixes.formulaValues)) continue
    const value = fixes.formulaValues[key] ?? fixes.formulaValues[cell.address] ?? ''
    writeCell(grid, cell.row, cell.col, value)
    applied += 1
  }

  for (const cell of errors) {
    const key = normalizeAddress(cell.address)
    let next: string | null = null
    switch (fixes.errorPolicy) {
      case 'blank':
        next = ''
        break
      case 'zero':
        next = '0'
        break
      case 'text':
        next = cell.error || cellAt(grid, cell.row, cell.col)
        break
      case 'manual': {
        if (!(key in fixes.errorValues) && !(cell.address in fixes.errorValues)) {
          next = ''
          break
        }
        next = fixes.errorValues[key] ?? fixes.errorValues[cell.address] ?? ''
        break
      }
    }
    if (next !== null) {
      writeCell(grid, cell.row, cell.col, next)
      applied += 1
    }
  }

  return { ok: true, grid, applied }
}

/**
 * Попытаться посчитать формулы без значения.
 *
 * Уже введённые вручную не перезаписываются. Неудача оставляет ячейку
 * для ручного ввода.
 */
export function computePendingFormulas(
  grid: readonly (readonly string[])[],
  pending: readonly PendingFormulaCell[],
  previous: Record<string, string> = {},
): { values: Record<string, string>; results: Record<string, EvalResult> } {
  const sheet = {
    get(address: string) {
      const key = normalizeAddress(address)
      if (key in previous) return previous[key] ?? null
      const parsed = parseAddress(key)
      if (!parsed) return null
      return grid[parsed.row - 1]?.[parsed.col - 1] ?? null
    },
  }

  const seed: Record<string, string> = {}
  for (const [address, value] of Object.entries(previous)) {
    if (String(value).trim() !== '') seed[normalizeAddress(address)] = value
  }
  const results = evaluatePending(pending, sheet, seed)
  const values: Record<string, string> = { ...seed }
  for (const cell of pending) {
    const key = normalizeAddress(cell.address)
    if (key in seed) continue
    const result = results[key]
    if (result?.ok) values[key] = formatEvalNumber(result.value)
  }
  return { values, results }
}

export function formulaFixStatus(
  pending: readonly PendingFormulaCell[],
  values: Record<string, string>,
): { fixed: number; total: number } {
  let fixed = 0
  for (const cell of pending) {
    const key = normalizeAddress(cell.address)
    const value = values[key] ?? values[cell.address]
    if (value !== undefined && String(value).trim() !== '') fixed += 1
  }
  return { fixed, total: pending.length }
}
