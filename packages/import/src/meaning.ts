import { inferColumn, isBlankCell, parseDate, parseNumber } from './infer'
import {
  detectValues,
  formatDateValue,
  formatNumberValue,
  formatPhone,
  looksLikePhone,
  valuesWord,
  type ValueIssue,
} from './values'

/**
 * Каталог D «смысл»: колонка выглядит как дата, число, телефон, email или
 * выбор из списка, но автоопределение оставило её текстом — обычно из-за
 * пары мусорных ячеек или разного написания одного и того же варианта.
 * Предложение всегда подтверждает человек: здесь только подсказка.
 */

export type CandidateType = 'date' | 'number' | 'phone' | 'email' | 'single_select'

export type TypeCandidate = {
  column: number
  columnName: string
  suggested: CandidateType
  /** Непустые значения колонки (без заголовка). */
  total: number
  /** Сколько значений подходят под предложенный тип. */
  matched: number
  /**
   * Ячейки, которые мешают: не распознанные значения для дат, чисел, телефонов
   * и email; для выбора из списка — ячейки с другим написанием варианта.
   */
  outliers: { row: number; col: number; value: string }[]
  /** Для выбора из списка: варианты по убыванию частоты, каноническое написание. */
  choices: string[]
}

/**
 * Проблемы значений для экрана. Колонка с предложением типа — один блок:
 * нормализация дат/чисел/телефонов входит в «Сделать …», поэтому отдельные
 * value-issues по этой колонке не показываем (и mixed_types тоже).
 */
export function detectValueProblems(grid: readonly (readonly string[])[]): ValueIssue[] {
  const byColumn = new Map(detectTypeCandidates(grid).map((candidate) => [candidate.column, candidate.suggested]))
  return detectValues(grid).filter((issue) => {
    if (!('column' in issue)) return true
    const suggested = byColumn.get(issue.column)
    if (!suggested) return true
    if (issue.kind === 'mixed_types') return false
    if (issue.kind === 'dates' && suggested === 'date') return false
    if (issue.kind === 'numbers' && suggested === 'number') return false
    if (issue.kind === 'phones' && suggested === 'phone') return false
    return true
  })
}

export const typeCandidateKey = (column: number): string => `type:${column}`

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zа-я]{2,}$/i
const MIN_VALUES = 3
const MIN_MATCHED = 2
const MIN_RATIO = 0.6
const MAX_CHOICES = 8
const MIN_SELECT_VALUES = 6

type Matcher = { type: Exclude<CandidateType, 'single_select'>; test: (value: string) => boolean }

const MATCHERS: readonly Matcher[] = [
  { type: 'date', test: (value) => parseDate(value) !== null },
  { type: 'number', test: (value) => parseNumber(value) !== null && !/^-?0\d/.test(value) },
  { type: 'phone', test: looksLikePhone },
  { type: 'email', test: (value) => EMAIL_RE.test(value) },
]

type Entry = { row: number; value: string }

function matchByShape(entries: readonly Entry[], column: number): Omit<TypeCandidate, 'column' | 'columnName' | 'choices'> | null {
  let best: { ratio: number; candidate: Omit<TypeCandidate, 'column' | 'columnName' | 'choices'> } | null = null
  for (const matcher of MATCHERS) {
    const outliers = entries
      .filter((entry) => !matcher.test(entry.value))
      .map((entry) => ({ row: entry.row, col: column, value: entry.value }))
    const matched = entries.length - outliers.length
    const ratio = matched / entries.length
    if (matched < MIN_MATCHED || ratio < MIN_RATIO) continue
    if (!best || ratio > best.ratio) {
      best = { ratio, candidate: { suggested: matcher.type, total: entries.length, matched, outliers } }
    }
  }
  return best?.candidate ?? null
}

function matchSelect(entries: readonly Entry[], column: number): Pick<TypeCandidate, 'suggested' | 'total' | 'matched' | 'outliers' | 'choices'> | null {
  if (entries.length < MIN_SELECT_VALUES) return null
  const groups = new Map<string, Map<string, number>>()
  for (const entry of entries) {
    const key = entry.value.toLowerCase().replace(/\s+/g, ' ')
    const spellings = groups.get(key) ?? new Map<string, number>()
    spellings.set(entry.value, (spellings.get(entry.value) ?? 0) + 1)
    groups.set(key, spellings)
  }
  if (groups.size < 2 || groups.size > MAX_CHOICES || groups.size * 2 > entries.length) return null

  const canonical = new Map<string, string>()
  const counts = new Map<string, number>()
  for (const [key, spellings] of groups) {
    const [top] = [...spellings.entries()].sort((a, b) => b[1] - a[1])
    canonical.set(key, top![0])
    counts.set(top![0], [...spellings.values()].reduce((sum, count) => sum + count, 0))
  }
  const choices = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name)
  const outliers = entries
    .filter((entry) => entry.value !== canonical.get(entry.value.toLowerCase().replace(/\s+/g, ' ')))
    .map((entry) => ({ row: entry.row, col: column, value: entry.value }))
  if (outliers.length === 0) return null
  return { suggested: 'single_select', total: entries.length, matched: entries.length, outliers, choices }
}

/** Предложения по колонкам, которые автоопределение оставило текстом. */
export function detectTypeCandidates(grid: readonly (readonly string[])[]): TypeCandidate[] {
  if (grid.length < 2) return []
  const width = grid.reduce((max, row) => Math.max(max, row.length), 0)
  const header = grid[0]!
  const found: TypeCandidate[] = []

  for (let column = 0; column < width; column += 1) {
    const entries: Entry[] = []
    for (let row = 1; row < grid.length; row += 1) {
      const raw = grid[row]![column] ?? ''
      if (isBlankCell(raw)) continue
      entries.push({ row, value: raw.trim() })
    }
    if (entries.length < MIN_VALUES) continue

    const inferred = inferColumn(entries.map((entry) => entry.value)).type
    if (inferred !== 'text' && inferred !== 'long_text') continue

    const columnName = (header[column] ?? '').trim() || `Колонка ${column + 1}`
    const shape = matchByShape(entries, column)
    if (shape) {
      found.push({ column, columnName, ...shape, choices: [] })
      continue
    }
    const select = matchSelect(entries, column)
    if (select) found.push({ column, columnName, ...select })
  }
  return found
}

const NOUN: Record<CandidateType, string> = {
  date: 'даты',
  number: 'числа',
  phone: 'телефоны',
  email: 'email-адреса',
  single_select: 'выбор из списка',
}

const ACTION: Record<CandidateType, string> = {
  date: 'Сделать датами',
  number: 'Сделать числами',
  phone: 'Сделать телефонами',
  email: 'Сделать email',
  single_select: 'Сделать выбором из списка',
}

function sampleOf(candidate: TypeCandidate): string {
  const values = candidate.outliers.slice(0, 3).map((item) => `«${item.value}»`)
  return values.length > 0 ? ` Не распознаны: ${values.join(', ')}.` : ''
}

/** Текст блока: что нашли и что случится после подтверждения. */
export function typeCandidateText(candidate: TypeCandidate): string {
  const name = `«${candidate.columnName}»`
  if (candidate.suggested === 'single_select') {
    const variants = candidate.choices.slice(0, 4).map((item) => `«${item}»`).join(', ')
    const count = candidate.outliers.length
    return `В колонке ${name} одни и те же варианты написаны по-разному: ${variants}. После подтверждения написание станет одинаковым в ${count} ${valuesWord(count)}.`
  }
  const head = `В колонке ${name} ${candidate.matched} ${valuesWord(candidate.matched)} из ${candidate.total} похожи на ${NOUN[candidate.suggested]}.`
  if (candidate.outliers.length === 0) return head
  const lossy = candidate.suggested === 'date' || candidate.suggested === 'number'
  const tail = lossy ? ' Нераспознанные станут пустыми.' : ' Нераспознанные останутся как есть.'
  return `${head}${sampleOf(candidate)}${tail}`
}

export function typeCandidateAction(candidate: TypeCandidate): string {
  return ACTION[candidate.suggested]
}

export function typeCandidateDoneText(candidate: TypeCandidate, decision: 'accepted' | 'text'): string {
  const name = `«${candidate.columnName}»`
  if (decision === 'text') return `Колонка ${name} оставлена текстом.`
  if (candidate.suggested === 'single_select') return `Колонка ${name} — выбор из списка, написание одинаковое.`
  return `Колонка ${name} — ${NOUN[candidate.suggested]}.`
}

/**
 * Решётка после подтверждения. Выбор из списка — к канону написания.
 * Дата/число/телефон — нормализация значений (нераспознанные даты и числа
 * станут пустыми; телефоны и email-аномалии остаются как есть).
 */
export function applyTypeCandidate(grid: readonly (readonly string[])[], candidate: TypeCandidate): string[][] {
  const next = grid.map((row) => [...row])
  if (candidate.suggested === 'single_select') {
    const canonical = new Map<string, string>()
    for (const choice of candidate.choices) canonical.set(choice.toLowerCase().replace(/\s+/g, ' '), choice)
    for (const cell of candidate.outliers) {
      const line = next[cell.row]
      if (!line) continue
      const key = cell.value.toLowerCase().replace(/\s+/g, ' ')
      const target = canonical.get(key)
      if (target !== undefined) line[cell.col] = target
    }
    return next
  }

  const outliers = new Set(candidate.outliers.map((cell) => `${cell.row}:${cell.col}`))
  const clearOutlier = candidate.suggested === 'date' || candidate.suggested === 'number'
  for (let row = 1; row < next.length; row += 1) {
    const line = next[row]
    if (!line) continue
    const raw = line[candidate.column] ?? ''
    if (isBlankCell(raw)) continue
    if (outliers.has(`${row}:${candidate.column}`)) {
      if (clearOutlier) line[candidate.column] = ''
      continue
    }
    if (candidate.suggested === 'phone') line[candidate.column] = formatPhone(raw)
    else if (candidate.suggested === 'date') line[candidate.column] = formatDateValue(raw)
    else if (candidate.suggested === 'number') line[candidate.column] = formatNumberValue(raw)
  }
  return next
}
