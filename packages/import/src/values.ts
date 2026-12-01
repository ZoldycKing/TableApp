/**
 * Каталог C: значения на шаге «Проверка» — даты, числа, телефоны, пробелы,
 * смешанные типы, ошибки формул в ячейках, дубли строк.
 *
 * Детектор смотрит на уже собранную решётку (после структуры и правок формул).
 * Правки меняют только решётку импорта; исходный файл не трогаем.
 */

import { isBlankCell, parseDate, parseNumber } from './infer'
import type { TypeCandidate } from './meaning'

export type ValueIssue =
  | {
      kind: 'dates'
      column: number
      columnName: string
      count: number
      sample: string[]
      cells: { row: number; col: number }[]
    }
  | {
      kind: 'numbers'
      column: number
      columnName: string
      count: number
      sample: string[]
      cells: { row: number; col: number }[]
    }
  | {
      kind: 'phones'
      column: number
      columnName: string
      count: number
      sample: string[]
      cells: { row: number; col: number }[]
    }
  | {
      kind: 'whitespace'
      column: number
      columnName: string
      count: number
      sample: string[]
      cells: { row: number; col: number }[]
    }
  | {
      kind: 'mixed_types'
      column: number
      columnName: string
      types: string[]
      sample: string[]
      cells: { row: number; col: number }[]
    }
  | {
      kind: 'formula_errors'
      count: number
      sample: string[]
      cells: { row: number; col: number; error: string }[]
    }
  | {
      kind: 'duplicate_rows'
      count: number
      /** Индексы строк-дубликатов в решётке (не первая копия). */
      rows: number[]
    }

export type ValueFixes = {
  normalizeDates?: boolean
  normalizeNumbers?: boolean
  normalizePhones?: boolean
  trimWhitespace?: boolean
  clearFormulaErrors?: boolean
  dropDuplicateRows?: boolean
  /** Смешанные типы: оставить колонку текстом (снять подсветку после trim). */
  treatMixedAsText?: boolean
  /**
   * Какие проблемы закрыты. Ключ — valueIssueKey(issue), чтобы две колонки
   * с датами закрывались независимо.
   */
  resolved?: Record<string, boolean>
  /** Снимок закрытых проблем — для блока «исправлено», даже если детект уже пуст. */
  closed?: ValueIssue[]
  /**
   * Ручные правки ячеек: ключ «row:col» (0-based в решётке) → новое значение.
   * Применяются после массовых нормализаций.
   */
  cellEdits?: Record<string, string>
  /**
   * Решения по предложениям типа колонки (каталог D). Ключ — typeCandidateKey.
   * Снимок предложения хранится здесь же: после принятия написание уже
   * выровнено, и детектор больше не нашёл бы предложение.
   */
  typeDecisions?: Record<string, TypeDecision>
}

export type TypeDecision = {
  decision: 'accepted' | 'text'
  candidate: TypeCandidate
}

/** Устойчивый ключ проблемы для resolved / UI. */
export function valueIssueKey(issue: ValueIssue): string {
  if ('column' in issue) return `${issue.kind}:${issue.column}`
  return issue.kind
}

export const defaultValueFixes = (): ValueFixes => ({
  resolved: {},
  closed: [],
  cellEdits: {},
})

/** Добавить/обновить снимок закрытой проблемы. */
export function rememberClosed(fixes: ValueFixes, issues: readonly ValueIssue[]): ValueFixes {
  const closed = [...(fixes.closed ?? [])]
  for (const issue of issues) {
    const key = valueIssueKey(issue)
    const index = closed.findIndex((item) => valueIssueKey(item) === key)
    if (index >= 0) closed[index] = issue
    else closed.push(issue)
  }
  return { ...fixes, closed }
}

const EXCEL_ERROR_RE = /^#(REF|N\/A|DIV\/0!|VALUE!|NAME\?|NULL!|NUM!|GETTING_DATA|CALC!)!?$/i
const CURRENCY_RE = /[₽$€£¥]/
const THOUSANDS_SPACE_RE = /\d[\d\s\u00a0]+\d/
const PHONE_DIGITS_RE = /^[+\d][\d\s()\-./]*$/
/** Дата уже в целевом виде ДД.ММ.ГГГГ (с опциональным временем). */
const TARGET_DATE_RE = /^\d{2}\.\d{2}\.\d{4}([ T]\d{1,2}:\d{2}(:\d{2})?)?$/

export function cellKey(row: number, col: number): string {
  return `${row}:${col}`
}

function widthOf(grid: readonly (readonly string[])[]): number {
  return grid.reduce((max, row) => Math.max(max, row.length), 0)
}

function pad(grid: readonly (readonly string[])[], width: number): string[][] {
  return grid.map((row) => {
    const line = [...row]
    while (line.length < width) line.push('')
    return line
  })
}

export function looksLikePhone(value: string): boolean {
  const digits = value.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15) return false
  return PHONE_DIGITS_RE.test(value.trim())
}

function phoneNeedsNormalize(value: string): boolean {
  if (!looksLikePhone(value)) return false
  const trimmed = value.trim()
  const digits = trimmed.replace(/\D/g, '')
  // Уже канон вида +7 999 123-45-67 или +79991234567 без мусора — всё равно
  // приводим к единому формату, если есть скобки/точки/лишние пробелы.
  if (/[()./]/.test(trimmed)) return true
  if (/\s{2,}/.test(trimmed)) return true
  if (digits.length === 11 && digits.startsWith('8')) return true
  if (digits.length === 10) return true
  if (trimmed !== formatPhone(trimmed)) return true
  return false
}

/** Канон: +7 999 123-45-67 для российских 10/11 цифр, иначе +цифры. */
export function formatPhone(value: string): string {
  let digits = value.replace(/\D/g, '')
  if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`
  if (digits.length === 10) digits = `7${digits}`
  if (digits.length === 11 && digits.startsWith('7')) {
    return `+7 ${digits.slice(1, 4)} ${digits.slice(4, 7)}-${digits.slice(7, 9)}-${digits.slice(9, 11)}`
  }
  return digits ? `+${digits}` : value.trim()
}

function numberNeedsNormalize(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '' || parseNumber(trimmed) === null) return false
  if (CURRENCY_RE.test(trimmed)) return true
  if (trimmed.includes(',')) return true
  if (THOUSANDS_SPACE_RE.test(trimmed) && /[\s\u00a0]/.test(trimmed)) return true
  if (trimmed.endsWith('%')) return true
  return false
}

/** Чистый вид числа: без валюты и группировки, запятая → точка. */
export function formatNumberValue(value: string): string {
  const n = parseNumber(value)
  if (n === null) return value.trim()
  // Проценты в файле «12%» → 0.12; показываем как десятичную дробь.
  if (Object.is(n, -0)) return '0'
  const asString = Number.isInteger(n) ? String(n) : String(n)
  return asString
}

function dateNeedsNormalize(value: string): boolean {
  const trimmed = value.trim()
  if (trimmed === '') return false
  if (TARGET_DATE_RE.test(trimmed)) return false
  return parseDate(trimmed) !== null
}

const DATE_PARTS = [
  /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/,
  /^(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})$/,
  /^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{2})$/,
]
const TIME_PART = /(\d{1,2}):(\d{2})(?::(\d{2}))?/

/** Привести дату к ДД.ММ.ГГГГ (время сохраняем, если было). Без UTC-сдвига. */
export function formatDateValue(value: string): string {
  const trimmed = value.trim()
  if (parseDate(trimmed) === null) return trimmed
  const datePart = trimmed.split(/[ T]/)[0] ?? ''
  let year = 0
  let month = 0
  let day = 0
  for (const pattern of DATE_PARTS) {
    const match = pattern.exec(datePart)
    if (!match) continue
    if (pattern === DATE_PARTS[1]) {
      year = Number(match[1]); month = Number(match[2]); day = Number(match[3])
    } else {
      day = Number(match[1]); month = Number(match[2]); year = Number(match[3])
      if (year < 100) year += year < 50 ? 2000 : 1900
    }
    break
  }
  if (!year) return trimmed
  const dd = String(day).padStart(2, '0')
  const mm = String(month).padStart(2, '0')
  const time = TIME_PART.exec(trimmed)
  if (!time) return `${dd}.${mm}.${year}`
  const hh = String(Number(time[1])).padStart(2, '0')
  const mi = String(Number(time[2])).padStart(2, '0')
  const ss = time[3] ? String(Number(time[3])).padStart(2, '0') : null
  return ss ? `${dd}.${mm}.${year} ${hh}:${mi}:${ss}` : `${dd}.${mm}.${year} ${hh}:${mi}`
}

function whitespaceNeedsFix(value: string): boolean {
  if (value === '') return false
  if (value !== value.trim()) return true
  if (/[\t\u00a0]/.test(value)) return true
  if (/  +/.test(value)) return true
  return false
}

export function formatWhitespace(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/\t/g, ' ').replace(/  +/g, ' ').trim()
}

function isExcelError(value: string): boolean {
  return EXCEL_ERROR_RE.test(value.trim()) || /^#(REF|N\/A|DIV\/0|VALUE|NAME|NULL|NUM|GETTING_DATA|CALC)/i.test(value.trim())
}

type CellKind = 'blank' | 'number' | 'date' | 'phone' | 'bool' | 'error' | 'text'

function classify(value: string): CellKind {
  if (isBlankCell(value)) return 'blank'
  if (isExcelError(value)) return 'error'
  if (parseNumber(value) !== null && !looksLikePhone(value)) return 'number'
  if (parseDate(value) !== null) return 'date'
  if (looksLikePhone(value)) return 'phone'
  const lower = value.trim().toLowerCase()
  if (['да', 'нет', 'true', 'false', 'yes', 'no'].includes(lower)) return 'bool'
  return 'text'
}

const TYPE_LABEL: Record<Exclude<CellKind, 'blank'>, string> = {
  number: 'числа',
  date: 'даты',
  phone: 'телефоны',
  bool: 'да/нет',
  error: 'ошибки',
  text: 'текст',
}

/**
 * Детектор значений. Первая строка считается заголовком, если hasHeader=true
 * (по умолчанию — да; на шаге «Проверка» структура уже выровнена).
 */
export function detectValues(
  grid: readonly (readonly string[])[],
  options: { hasHeader?: boolean } = {},
): ValueIssue[] {
  if (grid.length === 0) return []
  const width = widthOf(grid)
  const rows = pad(grid, width)
  const hasHeader = options.hasHeader !== false
  const headerRow = hasHeader ? 0 : -1
  const dataStart = hasHeader ? 1 : 0
  if (rows.length <= dataStart) return []

  const issues: ValueIssue[] = []
  const header = hasHeader ? rows[0]! : rows[0]!.map((_, index) => `Колонка ${index + 1}`)

  for (let col = 0; col < width; col += 1) {
    const columnName = (header[col] ?? '').trim() || `Колонка ${col + 1}`
    const dateCells: { row: number; col: number }[] = []
    const dateSample: string[] = []
    const numberCells: { row: number; col: number }[] = []
    const numberSample: string[] = []
    const phoneCells: { row: number; col: number }[] = []
    const phoneSample: string[] = []
    const spaceCells: { row: number; col: number }[] = []
    const spaceSample: string[] = []
    const kinds = new Map<Exclude<CellKind, 'blank'>, number>()
    const mixedCells: { row: number; col: number }[] = []
    const mixedSample: string[] = []

    for (let row = dataStart; row < rows.length; row += 1) {
      const raw = rows[row]![col] ?? ''
      if (isBlankCell(raw)) continue
      const kind = classify(raw)
      if (kind !== 'blank') kinds.set(kind, (kinds.get(kind) ?? 0) + 1)

      if (dateNeedsNormalize(raw)) {
        dateCells.push({ row, col })
        if (dateSample.length < 3 && !dateSample.includes(raw.trim())) dateSample.push(raw.trim())
      }
      // Телефон важнее числа: «8 900 111 22 33» формально похож на число с пробелами.
      if (phoneNeedsNormalize(raw) || looksLikePhone(raw)) {
        if (phoneNeedsNormalize(raw)) {
          phoneCells.push({ row, col })
          if (phoneSample.length < 3 && !phoneSample.includes(raw.trim())) phoneSample.push(raw.trim())
        }
      } else if (numberNeedsNormalize(raw)) {
        numberCells.push({ row, col })
        if (numberSample.length < 3 && !numberSample.includes(raw.trim())) numberSample.push(raw.trim())
      }
      // Пробелы отдельно, если это не уже покрыто датой/числом/телефоном
      // (иначе одна ячейка «  1 200 ₽ » даст три блока). Для дат/телефонов
      // нормализация сама убирает пробелы; для «чистого» текста — отдельный блок.
      if (whitespaceNeedsFix(raw) && kind === 'text') {
        spaceCells.push({ row, col })
        if (spaceSample.length < 3) spaceSample.push(`«${raw}»`)
      }
    }

    if (dateCells.length > 0) {
      issues.push({
        kind: 'dates',
        column: col,
        columnName,
        count: dateCells.length,
        sample: dateSample,
        cells: dateCells,
      })
    }
    if (numberCells.length > 0) {
      issues.push({
        kind: 'numbers',
        column: col,
        columnName,
        count: numberCells.length,
        sample: numberSample,
        cells: numberCells,
      })
    }
    if (phoneCells.length > 0) {
      issues.push({
        kind: 'phones',
        column: col,
        columnName,
        count: phoneCells.length,
        sample: phoneSample,
        cells: phoneCells,
      })
    }
    if (spaceCells.length > 0) {
      issues.push({
        kind: 'whitespace',
        column: col,
        columnName,
        count: spaceCells.length,
        sample: spaceSample,
        cells: spaceCells,
      })
    }

    const present = [...kinds.entries()].filter(([, count]) => count > 0).map(([kind]) => kind)
    // Смешанные типы: минимум два разных «серьёзных» вида, и меньшинство ≥ 1.
    if (present.length >= 2) {
      const total = present.reduce((sum, kind) => sum + (kinds.get(kind) ?? 0), 0)
      const dominant = Math.max(...present.map((kind) => kinds.get(kind) ?? 0))
      if (dominant < total) {
        for (let row = dataStart; row < rows.length; row += 1) {
          const raw = rows[row]![col] ?? ''
          if (isBlankCell(raw)) continue
          mixedCells.push({ row, col })
          if (mixedSample.length < 3 && !mixedSample.includes(raw.trim())) mixedSample.push(raw.trim())
        }
        issues.push({
          kind: 'mixed_types',
          column: col,
          columnName,
          types: present.map((kind) => TYPE_LABEL[kind]),
          sample: mixedSample,
          cells: mixedCells,
        })
      }
    }
  }

  const errorCells: { row: number; col: number; error: string }[] = []
  const errorSample: string[] = []
  for (let row = dataStart; row < rows.length; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const raw = rows[row]![col] ?? ''
      if (!isExcelError(raw)) continue
      errorCells.push({ row, col, error: raw.trim() })
      if (errorSample.length < 5 && !errorSample.includes(raw.trim())) errorSample.push(raw.trim())
    }
  }
  if (errorCells.length > 0) {
    issues.push({
      kind: 'formula_errors',
      count: errorCells.length,
      sample: errorSample,
      cells: errorCells,
    })
  }

  const seen = new Map<string, number>()
  const dupRows: number[] = []
  for (let row = dataStart; row < rows.length; row += 1) {
    const line = rows[row]!
    if (line.every((cell) => isBlankCell(cell))) continue
    const key = line.map((cell) => cell.trim().toLowerCase()).join('\u0001')
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, row)
      continue
    }
    dupRows.push(row)
  }
  if (dupRows.length > 0) {
    issues.push({ kind: 'duplicate_rows', count: dupRows.length, rows: dupRows })
  }

  return issues
}

export function valueIssueText(issue: ValueIssue): string {
  switch (issue.kind) {
    case 'dates': {
      const sample = issue.sample.length > 0 ? ` Например: ${issue.sample.map((item) => `«${item}»`).join(', ')}.` : ''
      return issue.count === 1
        ? `В колонке «${issue.columnName}» дата в другом формате.${sample}`
        : `В колонке «${issue.columnName}» ${issue.count} дат в разных форматах.${sample}`
    }
    case 'numbers': {
      const sample = issue.sample.length > 0 ? ` Например: ${issue.sample.map((item) => `«${item}»`).join(', ')}.` : ''
      return issue.count === 1
        ? `В колонке «${issue.columnName}» число с пробелами, запятой или валютой.${sample}`
        : `В колонке «${issue.columnName}» ${issue.count} чисел с пробелами, запятой или валютой.${sample}`
    }
    case 'phones': {
      const sample = issue.sample.length > 0 ? ` Например: ${issue.sample.map((item) => `«${item}»`).join(', ')}.` : ''
      return issue.count === 1
        ? `В колонке «${issue.columnName}» телефон в разном написании.${sample}`
        : `В колонке «${issue.columnName}» ${issue.count} телефонов в разном написании.${sample}`
    }
    case 'whitespace':
      return issue.count === 1
        ? `В колонке «${issue.columnName}» лишние пробелы в ячейке.`
        : `В колонке «${issue.columnName}» лишние пробелы в ${issue.count} ячейках.`
    case 'mixed_types':
      return `В колонке «${issue.columnName}» смешанные типы: ${issue.types.join(', ')}. Например: ${issue.sample.map((item) => `«${item}»`).join(', ')}.`
    case 'formula_errors': {
      const sample = issue.sample.join(', ')
      return issue.count === 1
        ? `Ошибка формулы в ячейке (${sample}).`
        : `Ошибок формул: ${issue.count} (${sample}).`
    }
    case 'duplicate_rows':
      return issue.count === 1
        ? 'Одна повторяющаяся строка.'
        : `Повторяющихся строк: ${issue.count}.`
  }
}

export function valueIssueAction(issue: ValueIssue): string {
  switch (issue.kind) {
    case 'dates':
      return 'Привести даты к 24.11.2026'
    case 'numbers':
      return 'Убрать пробелы и валюту'
    case 'phones':
      return 'Привести телефоны'
    case 'whitespace':
      return 'Убрать пробелы'
    case 'mixed_types':
      return 'Оставить текстом'
    case 'formula_errors':
      return 'Очистить ошибки'
    case 'duplicate_rows':
      return 'Убрать дубликаты'
  }
}

export function valueIssueDoneText(issue: ValueIssue): string {
  switch (issue.kind) {
    case 'dates':
      return `Даты в «${issue.columnName}» приведены к ДД.ММ.ГГГГ.`
    case 'numbers':
      return `Числа в «${issue.columnName}» очищены от пробелов и валюты.`
    case 'phones':
      return `Телефоны в «${issue.columnName}» приведены к одному виду.`
    case 'whitespace':
      return `Лишние пробелы в «${issue.columnName}» убраны.`
    case 'mixed_types':
      return `Колонка «${issue.columnName}» оставлена текстом.`
    case 'formula_errors':
      return 'Ошибки формул очищены.'
    case 'duplicate_rows':
      return 'Повторяющиеся строки убраны.'
  }
}

/** Рекомендуемые правки для «Исправить автоматически». */
export function recommendedValueFixes(issues: readonly ValueIssue[]): ValueFixes {
  const fixes: ValueFixes = { ...defaultValueFixes(), resolved: {} }
  for (const issue of issues) {
    switch (issue.kind) {
      case 'dates':
        fixes.normalizeDates = true
        break
      case 'numbers':
        fixes.normalizeNumbers = true
        break
      case 'phones':
        fixes.normalizePhones = true
        break
      case 'whitespace':
        fixes.trimWhitespace = true
        break
      case 'mixed_types':
        fixes.treatMixedAsText = true
        break
      case 'formula_errors':
        fixes.clearFormulaErrors = true
        break
      case 'duplicate_rows':
        fixes.dropDuplicateRows = true
        break
    }
    fixes.resolved![valueIssueKey(issue)] = true
  }
  return fixes
}

/** Сколько ячеек отличается между двумя решётками с одинаковыми строками по индексу. */
export function countChangedCells(
  before: readonly (readonly string[])[],
  after: readonly (readonly string[])[],
): number {
  let changed = 0
  const rows = Math.min(before.length, after.length)
  for (let row = 0; row < rows; row += 1) {
    const line = before[row]!
    const next = after[row]!
    const width = Math.max(line.length, next.length)
    for (let col = 0; col < width; col += 1) {
      if ((line[col] ?? '') !== (next[col] ?? '')) changed += 1
    }
  }
  return changed
}

/** «значение» / «значения» / «значений» по числу. */
export function valuesWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) return 'значений'
  if (ones === 1) return 'значение'
  if (ones >= 2 && ones <= 4) return 'значения'
  return 'значений'
}

export function openValueCount(issues: readonly ValueIssue[], fixes: ValueFixes): number {
  const resolved = fixes.resolved ?? {}
  return issues.filter((issue) => !resolved[valueIssueKey(issue)]).length
}

/**
 * Ячейки, которые ещё подсвечиваем жёлтым (открытые проблемы).
 * Ключ — cellKey(row, col).
 */
/** Подсветка проблемных ячеек с известной шириной решётки. */
export function problemCellsForGrid(
  issues: readonly ValueIssue[],
  fixes: ValueFixes,
  width: number,
): Set<string> {
  const resolved = fixes.resolved ?? {}
  const keys = new Set<string>()
  for (const issue of issues) {
    if (resolved[valueIssueKey(issue)]) continue
    if (issue.kind === 'duplicate_rows') {
      for (const row of issue.rows) {
        for (let col = 0; col < width; col += 1) keys.add(cellKey(row, col))
      }
      continue
    }
    for (const cell of issue.cells) keys.add(cellKey(cell.row, cell.col))
  }
  return keys
}

/**
 * Применить правки значений к решётке.
 * Сначала массовые нормализации по флагам, затем ручные cellEdits, затем дроп дублей.
 */
export function applyValueFixes(
  grid: readonly (readonly string[])[],
  issues: readonly ValueIssue[],
  fixes: ValueFixes,
  options: { hasHeader?: boolean } = {},
): string[][] {
  if (grid.length === 0) return []
  const width = widthOf(grid)
  let rows = pad(grid, width)
  const hasHeader = options.hasHeader !== false
  const dataStart = hasHeader ? 1 : 0

  const dateCols = new Set(
    issues.filter((issue) => issue.kind === 'dates').map((issue) => (issue as Extract<ValueIssue, { kind: 'dates' }>).column),
  )
  const numberCols = new Set(
    issues.filter((issue) => issue.kind === 'numbers').map((issue) => (issue as Extract<ValueIssue, { kind: 'numbers' }>).column),
  )
  const phoneCols = new Set(
    issues.filter((issue) => issue.kind === 'phones').map((issue) => (issue as Extract<ValueIssue, { kind: 'phones' }>).column),
  )
  const spaceCols = new Set(
    issues.filter((issue) => issue.kind === 'whitespace').map((issue) => (issue as Extract<ValueIssue, { kind: 'whitespace' }>).column),
  )

  for (let row = dataStart; row < rows.length; row += 1) {
    for (let col = 0; col < width; col += 1) {
      let value = rows[row]![col] ?? ''
      if (fixes.normalizeDates && dateCols.has(col) && dateNeedsNormalize(value)) {
        value = formatDateValue(value)
      }
      if (fixes.normalizeNumbers && numberCols.has(col) && numberNeedsNormalize(value)) {
        value = formatNumberValue(value)
      }
      if (fixes.normalizePhones && phoneCols.has(col) && phoneNeedsNormalize(value)) {
        value = formatPhone(value)
      }
      if (fixes.trimWhitespace && spaceCols.has(col) && whitespaceNeedsFix(value)) {
        value = formatWhitespace(value)
      }
      if (fixes.clearFormulaErrors && isExcelError(value)) {
        value = ''
      }
      rows[row]![col] = value
    }
  }

  // treatMixedAsText — только пометка resolved; значения уже текст в решётке.

  if (fixes.cellEdits) {
    for (const [key, value] of Object.entries(fixes.cellEdits)) {
      const [rowText, colText] = key.split(':')
      const row = Number(rowText)
      const col = Number(colText)
      if (!Number.isInteger(row) || !Number.isInteger(col)) continue
      if (row < 0 || col < 0 || row >= rows.length || col >= width) continue
      rows[row]![col] = value
    }
  }

  if (fixes.dropDuplicateRows) {
    const issue = issues.find((item) => item.kind === 'duplicate_rows') as
      | Extract<ValueIssue, { kind: 'duplicate_rows' }>
      | undefined
    if (issue && issue.rows.length > 0) {
      // Пересчитываем дубли по текущим значениям — после нормализаций ключи могли совпасть иначе.
      const seen = new Set<string>()
      const keep: string[][] = []
      rows.forEach((line, index) => {
        if (index < dataStart) {
          keep.push(line)
          return
        }
        if (line.every((cell) => isBlankCell(cell))) {
          keep.push(line)
          return
        }
        const key = line.map((cell) => cell.trim().toLowerCase()).join('\u0001')
        if (seen.has(key)) return
        seen.add(key)
        keep.push(line)
      })
      rows = keep
    }
  }

  return rows
}
