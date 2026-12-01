/**
 * Каталог B: структура листа — заголовки, пустые ряды, итоги, несколько таблиц.
 *
 * Детектор смотрит на уже собранную решётку и на метаданные Excel (объединения,
 * скрытые строки/колонки). Каждая находка — отдельная проблема с рекомендуемым
 * действием; применение правок не меняет исходный файл, только решётку импорта.
 */

import { looksLikeHeader } from './build'
import { isBlankCell } from './infer'

export type StructureMeta = {
  /** Диапазоны объединений в Excel-нотации, например «A1:B2». */
  merges?: readonly string[]
  /** Номера Excel-строк (с 1), которые скрыты. */
  hiddenRows?: readonly number[]
  /** Номера Excel-колонок (с 1), которые скрыты. */
  hiddenColumns?: readonly number[]
  /**
   * Соответствие индекса решётки (0-based) → номер Excel-строки.
   * Нужен, чтобы скрытые строки сопоставить с решёткой после пропуска пустых.
   */
  excelRows?: readonly number[]
}

export type StructureIssue =
  | { kind: 'header_pick'; suggested: number; candidates: number[] }
  | { kind: 'multiline_header'; rows: number[] }
  | { kind: 'empty_headers'; columns: number[] }
  | { kind: 'duplicate_headers'; names: string[]; columns: number[] }
  | { kind: 'merged_cells'; count: number; sample: string[] }
  | { kind: 'empty_rows'; count: number }
  | { kind: 'empty_columns'; columns: number[] }
  | { kind: 'total_rows'; rows: number[]; labels: string[] }
  | { kind: 'multi_table'; tables: { start: number; end: number; rows: number }[] }
  | { kind: 'hidden_rows'; count: number; rows: number[] }
  | { kind: 'hidden_columns'; columns: number[] }

/** Что человек выбрал по каждой проблеме. Ключ — kind. */
export type StructureFixes = {
  /** 0-based индекс строки заголовка в исходной решётке. */
  headerRow?: number
  flattenMultilineHeader?: boolean
  fillEmptyHeaders?: boolean
  uniqueHeaders?: boolean
  expandMerges?: boolean
  skipEmptyRows?: boolean
  dropEmptyColumns?: boolean
  skipTotalRows?: boolean
  takeFirstTable?: boolean
  skipHiddenRows?: boolean
  dropHiddenColumns?: boolean
  /** Какие виды проблем человек уже закрыл (в т.ч. «оставить как есть»). */
  resolved?: Partial<Record<StructureIssue['kind'], boolean>>
}

export const defaultStructureFixes = (): StructureFixes => ({
  skipEmptyRows: true,
  resolved: {},
})

/** \b в JS не работает с кириллицей — якорим конец подписи явно. */
const TOTAL_RE = /^(итого?|всего|сумма|total|sum|grand\s*total)(?=$|[\s\d:.\-—(/])/i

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

function filledCount(row: readonly string[]): number {
  return row.filter((cell) => !isBlankCell(cell)).length
}

function isTotalRow(row: readonly string[]): boolean {
  const filled = row.filter((cell) => !isBlankCell(cell))
  if (filled.length === 0) return false
  const first = filled[0]!.trim()
  if (TOTAL_RE.test(first)) return true
  // Строка, где почти все ячейки — числа, а первая подпись «Итого»-подобная.
  return filled.length >= 2 && TOTAL_RE.test(first)
}

function findHeaderCandidates(grid: readonly (readonly string[])[]): number[] {
  const candidates: number[] = []
  const limit = Math.min(grid.length, 10)
  for (let index = 0; index < limit; index += 1) {
    const row = grid[index]!
    if (filledCount(row) < 2) continue
    if (looksLikeHeader(row)) candidates.push(index)
  }
  return candidates
}

function findMultilineHeader(grid: readonly (readonly string[])[], headerRow: number): number[] {
  if (headerRow < 0 || headerRow >= grid.length) return []
  if (!looksLikeHeader(grid[headerRow]!)) return []
  const rows = [headerRow]
  for (let index = headerRow + 1; index < Math.min(grid.length, headerRow + 4); index += 1) {
    const row = grid[index]!
    if (!looksLikeHeader(row)) break
    // Вторая «шапка» без данных между — многострочный заголовок.
    rows.push(index)
  }
  if (rows.length < 2) return []
  // Весь лист из текста («Анна / Казань») тоже проходит looksLikeHeader —
  // многострочной шапкой считаем только блок, после которого есть строка-данные
  // или который не съедает почти весь лист.
  const after = rows[rows.length - 1]! + 1
  // Если после блока снова «похоже на шапку» — это текстовые данные, не шапка.
  if (after < grid.length && looksLikeHeader(grid[after]!)) return []
  // Блок, который съел весь лист без строки данных, — тоже не шапка.
  if (after >= grid.length) return []
  return rows
}

function emptyHeaderColumns(header: readonly string[]): number[] {
  return header
    .map((cell, index) => (isBlankCell(cell) ? index : -1))
    .filter((index) => index >= 0)
}

function duplicateHeaderColumns(header: readonly string[]): { names: string[]; columns: number[] } {
  const seen = new Map<string, number>()
  const names: string[] = []
  const columns: number[] = []
  header.forEach((cell, index) => {
    const key = cell.trim().toLowerCase()
    if (key === '') return
    const first = seen.get(key)
    if (first === undefined) {
      seen.set(key, index)
      return
    }
    if (!names.includes(cell.trim())) names.push(cell.trim())
    if (!columns.includes(first)) columns.push(first)
    columns.push(index)
  })
  return { names, columns }
}

function emptyColumnIndexes(grid: readonly (readonly string[])[], width: number, headerRow: number): number[] {
  const empty: number[] = []
  for (let column = 0; column < width; column += 1) {
    let has = false
    for (let row = 0; row < grid.length; row += 1) {
      if (row === headerRow) continue
      if (!isBlankCell(grid[row]![column] ?? '')) {
        has = true
        break
      }
    }
    if (!has) empty.push(column)
  }
  return empty
}

function emptyDataRowCount(grid: readonly (readonly string[])[], headerRow: number): number {
  let count = 0
  for (let row = 0; row < grid.length; row += 1) {
    if (row === headerRow) continue
    if (grid[row]!.every((cell) => isBlankCell(cell))) count += 1
  }
  return count
}

function findTotalRows(grid: readonly (readonly string[])[], headerRow: number): { rows: number[]; labels: string[] } {
  const rows: number[] = []
  const labels: string[] = []
  for (let row = 0; row < grid.length; row += 1) {
    if (row === headerRow) continue
    if (!isTotalRow(grid[row]!)) continue
    rows.push(row)
    const label = grid[row]!.find((cell) => !isBlankCell(cell))?.trim() ?? 'Итого'
    if (!labels.includes(label)) labels.push(label)
  }
  return { rows, labels }
}

/**
 * Несколько таблиц: блоки непустых строк, разделённые пустыми.
 * Считаем «несколько», только если блоков ≥ 2 и у каждого ≥ 2 строки.
 */
function findTables(grid: readonly (readonly string[])[]): { start: number; end: number; rows: number }[] {
  const tables: { start: number; end: number; rows: number }[] = []
  let start = -1
  let count = 0
  for (let row = 0; row < grid.length; row += 1) {
    const empty = grid[row]!.every((cell) => isBlankCell(cell))
    if (!empty) {
      if (start < 0) start = row
      count += 1
      continue
    }
    if (start >= 0 && count >= 2) tables.push({ start, end: row - 1, rows: count })
    start = -1
    count = 0
  }
  if (start >= 0 && count >= 2) tables.push({ start, end: grid.length - 1, rows: count })
  return tables
}

function hiddenRowsInGrid(meta: StructureMeta | undefined): number[] {
  if (!meta?.hiddenRows?.length) return []
  if (!meta.excelRows?.length) {
    // Если решётка = Excel-строки подряд с 1.
    return meta.hiddenRows.map((excel) => excel - 1).filter((index) => index >= 0)
  }
  const hidden = new Set(meta.hiddenRows)
  const rows: number[] = []
  meta.excelRows.forEach((excel, index) => {
    if (hidden.has(excel)) rows.push(index)
  })
  return rows
}

/** Детектор структуры листа. */
export function detectStructure(
  grid: readonly (readonly string[])[],
  meta: StructureMeta = {},
): StructureIssue[] {
  if (grid.length === 0) return []
  const width = widthOf(grid)
  const normalized = pad(grid, width)
  const issues: StructureIssue[] = []

  const candidates = findHeaderCandidates(normalized)
  const suggested = candidates[0] ?? 0
  const firstLooks = looksLikeHeader(normalized[0] ?? [])
  if (!firstLooks || (candidates.length > 1 && candidates[0] !== 0)) {
    issues.push({
      kind: 'header_pick',
      suggested: candidates[0] ?? 0,
      candidates: candidates.length > 0 ? candidates : [0],
    })
  }

  const headerRow = firstLooks ? 0 : suggested
  const multiline = findMultilineHeader(normalized, headerRow)
  if (multiline.length >= 2) issues.push({ kind: 'multiline_header', rows: multiline })

  const header = normalized[headerRow] ?? []
  const emptyHeaders = emptyHeaderColumns(header)
  if (emptyHeaders.length > 0) issues.push({ kind: 'empty_headers', columns: emptyHeaders })

  const duplicates = duplicateHeaderColumns(header)
  if (duplicates.names.length > 0) {
    issues.push({ kind: 'duplicate_headers', names: duplicates.names, columns: duplicates.columns })
  }

  if (meta.merges && meta.merges.length > 0) {
    issues.push({
      kind: 'merged_cells',
      count: meta.merges.length,
      sample: meta.merges.slice(0, 5),
    })
  }

  const emptyRows = emptyDataRowCount(normalized, headerRow)
  if (emptyRows > 0) issues.push({ kind: 'empty_rows', count: emptyRows })

  const emptyColumns = emptyColumnIndexes(normalized, width, headerRow)
  if (emptyColumns.length > 0) issues.push({ kind: 'empty_columns', columns: emptyColumns })

  const totals = findTotalRows(normalized, headerRow)
  if (totals.rows.length > 0) issues.push({ kind: 'total_rows', rows: totals.rows, labels: totals.labels })

  const tables = findTables(normalized)
  if (tables.length >= 2) issues.push({ kind: 'multi_table', tables })

  const hiddenRowIndexes = hiddenRowsInGrid(meta)
  if (hiddenRowIndexes.length > 0) {
    issues.push({ kind: 'hidden_rows', count: hiddenRowIndexes.length, rows: hiddenRowIndexes.slice(0, 20) })
  }

  if (meta.hiddenColumns && meta.hiddenColumns.length > 0) {
    issues.push({
      kind: 'hidden_columns',
      columns: meta.hiddenColumns.map((column) => column - 1).filter((column) => column >= 0 && column < width),
    })
  }

  return issues
}

export function structureIssueText(issue: StructureIssue): string {
  switch (issue.kind) {
    case 'header_pick':
      return issue.suggested === 0
        ? 'Строка заголовков не распознана. Укажите, какая строка — названия колонок.'
        : `Заголовки, похоже, в строке ${issue.suggested + 1}. Проверьте или выберите другую.`
    case 'multiline_header':
      return `Заголовки занимают ${issue.rows.length} строки (${issue.rows.map((row) => row + 1).join('–')}). Их можно объединить в одну.`
    case 'empty_headers':
      return issue.columns.length === 1
        ? `Пустой заголовок в колонке ${issue.columns[0]! + 1}.`
        : `Пустые заголовки в колонках ${issue.columns.map((column) => column + 1).join(', ')}.`
    case 'duplicate_headers':
      return `Повторяющиеся названия колонок: ${issue.names.map((name) => `«${name}»`).join(', ')}.`
    case 'merged_cells': {
      const sample = issue.sample.join(', ')
      const extra = issue.count > issue.sample.length ? ' и другие' : ''
      return issue.count === 1
        ? `Объединённые ячейки: ${sample}. Значение будет в первой ячейке диапазона.`
        : `Объединённых ячеек: ${issue.count} (${sample}${extra}).`
    }
    case 'empty_rows':
      return `Пустых строк внутри данных: ${issue.count}.`
    case 'empty_columns':
      return issue.columns.length === 1
        ? `Пустая колонка ${issue.columns[0]! + 1}.`
        : `Пустые колонки: ${issue.columns.map((column) => column + 1).join(', ')}.`
    case 'total_rows':
      return issue.rows.length === 1
        ? `Строка итогов «${issue.labels[0]}» — обычно её не импортируют.`
        : `Строк итогов: ${issue.rows.length} (${issue.labels.join(', ')}).`
    case 'multi_table':
      return `На листе ${issue.tables.length} таблицы, разделённые пустыми строками. За один раз берётся одна.`
    case 'hidden_rows':
      return `Скрытых строк: ${issue.count}.`
    case 'hidden_columns':
      return issue.columns.length === 1
        ? `Скрыта колонка ${issue.columns[0]! + 1}.`
        : `Скрытые колонки: ${issue.columns.map((column) => column + 1).join(', ')}.`
  }
}

export function structureIssueAction(issue: StructureIssue): string {
  switch (issue.kind) {
    case 'header_pick':
      return `Взять строку ${issue.suggested + 1}`
    case 'multiline_header':
      return 'Объединить в одну'
    case 'empty_headers':
      return 'Заполнить пустые'
    case 'duplicate_headers':
      return 'Сделать уникальными'
    case 'merged_cells':
      return 'Повторить значение'
    case 'empty_rows':
      return 'Пропустить пустые'
    case 'empty_columns':
      return 'Убрать пустые колонки'
    case 'total_rows':
      return 'Пропустить итоги'
    case 'multi_table':
      return 'Взять первую таблицу'
    case 'hidden_rows':
      return 'Пропустить скрытые'
    case 'hidden_columns':
      return 'Убрать скрытые колонки'
  }
}

/** Рекомендуемые правки по умолчанию (для «Исправить автоматически»). */
export function recommendedStructureFixes(issues: readonly StructureIssue[]): StructureFixes {
  const fixes: StructureFixes = { ...defaultStructureFixes(), resolved: {} }
  for (const issue of issues) {
    switch (issue.kind) {
      case 'header_pick':
        fixes.headerRow = issue.suggested
        break
      case 'multiline_header':
        fixes.flattenMultilineHeader = true
        break
      case 'empty_headers':
        fixes.fillEmptyHeaders = true
        break
      case 'duplicate_headers':
        fixes.uniqueHeaders = true
        break
      case 'merged_cells':
        fixes.expandMerges = true
        break
      case 'empty_rows':
        fixes.skipEmptyRows = true
        break
      case 'empty_columns':
        fixes.dropEmptyColumns = true
        break
      case 'total_rows':
        fixes.skipTotalRows = true
        break
      case 'multi_table':
        fixes.takeFirstTable = true
        break
      case 'hidden_rows':
        fixes.skipHiddenRows = true
        break
      case 'hidden_columns':
        fixes.dropHiddenColumns = true
        break
    }
    fixes.resolved![issue.kind] = true
  }
  return fixes
}

function uniqueHeaderNames(header: readonly string[]): string[] {
  const used = new Map<string, number>()
  return header.map((name, index) => {
    const base = name.trim() === '' ? `Колонка ${index + 1}` : name.trim()
    const seen = used.get(base.toLowerCase()) ?? 0
    used.set(base.toLowerCase(), seen + 1)
    return seen === 0 ? base : `${base} ${seen + 1}`
  })
}

function parseMerge(range: string): { r1: number; c1: number; r2: number; c2: number } | null {
  const match = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i.exec(range.trim())
  if (!match) return null
  const col = (letters: string) => {
    let value = 0
    for (const ch of letters.toUpperCase()) value = value * 26 + (ch.charCodeAt(0) - 64)
    return value
  }
  return {
    c1: col(match[1]!),
    r1: Number(match[2]),
    c2: col(match[3]!),
    r2: Number(match[4]),
  }
}

/**
 * Применить правки структуры к решётке.
 *
 * `excelRows` в meta обновляется вызывающим при необходимости; здесь возвращаем
 * только новую решётку.
 */
export function applyStructureFixes(
  grid: readonly (readonly string[])[],
  issues: readonly StructureIssue[],
  fixes: StructureFixes,
  meta: StructureMeta = {},
): string[][] {
  if (grid.length === 0) return []
  const width = widthOf(grid)
  let rows = pad(grid, width)
  let excelRows = meta.excelRows ? [...meta.excelRows] : rows.map((_, index) => index + 1)

  const byKind = new Map(issues.map((issue) => [issue.kind, issue]))

  if (fixes.takeFirstTable) {
    const issue = byKind.get('multi_table') as Extract<StructureIssue, { kind: 'multi_table' }> | undefined
    const first = issue?.tables[0]
    if (first) {
      rows = rows.slice(first.start, first.end + 1)
      excelRows = excelRows.slice(first.start, first.end + 1)
    }
  }

  let headerRow = fixes.headerRow ?? 0
  if (headerRow < 0 || headerRow >= rows.length) headerRow = 0

  if (fixes.flattenMultilineHeader) {
    const issue = byKind.get('multiline_header') as Extract<StructureIssue, { kind: 'multiline_header' }> | undefined
    const block = issue?.rows.filter((row) => row >= 0 && row < rows.length) ?? []
    if (block.length >= 2) {
      const combined = rows[block[0]!]!.map((_, column) => {
        const parts = block
          .map((row) => rows[row]![column]?.trim() ?? '')
          .filter((part) => part !== '')
        return parts.join(' ').trim()
      })
      const drop = new Set(block.slice(1))
      rows = rows.filter((_, index) => !drop.has(index))
      excelRows = excelRows.filter((_, index) => !drop.has(index))
      rows[block[0]!] = combined
      headerRow = block[0]!
    }
  }

  if (fixes.headerRow !== undefined && fixes.headerRow > 0 && fixes.headerRow < rows.length) {
    // Строки до заголовка отбрасываем — это обычно шапка отчёта.
    rows = rows.slice(fixes.headerRow)
    excelRows = excelRows.slice(fixes.headerRow)
    headerRow = 0
  }

  if (fixes.expandMerges && meta.merges?.length) {
    for (const range of meta.merges) {
      const parsed = parseMerge(range)
      if (!parsed) continue
      // Индексы в текущей решётке через excelRows.
      const rowIndex = (excel: number) => excelRows.indexOf(excel)
      const r1 = rowIndex(parsed.r1)
      const r2 = rowIndex(parsed.r2)
      if (r1 < 0) continue
      const master = rows[r1]![parsed.c1 - 1] ?? ''
      const lastRow = r2 >= 0 ? r2 : r1
      for (let row = r1; row <= lastRow; row += 1) {
        for (let col = parsed.c1; col <= parsed.c2; col += 1) {
          if (row === r1 && col === parsed.c1) continue
          if (!rows[row]) continue
          if (isBlankCell(rows[row]![col - 1] ?? '')) rows[row]![col - 1] = master
        }
      }
    }
  }

  if (fixes.fillEmptyHeaders || fixes.uniqueHeaders) {
    let header = [...(rows[headerRow] ?? [])]
    if (fixes.fillEmptyHeaders) {
      header = header.map((cell, index) => (isBlankCell(cell) ? `Колонка ${index + 1}` : cell))
    }
    if (fixes.uniqueHeaders) header = uniqueHeaderNames(header)
    rows[headerRow] = header
  }

  const dropRow = new Set<number>()

  if (fixes.skipHiddenRows) {
    const issue = byKind.get('hidden_rows') as Extract<StructureIssue, { kind: 'hidden_rows' }> | undefined
    for (const row of issue?.rows ?? []) {
      // После срезов индексы могли сдвинуться — сопоставляем по excel.
      const excel = meta.excelRows?.[row]
      if (excel === undefined) {
        if (row >= 0 && row < rows.length && row !== headerRow) dropRow.add(row)
        continue
      }
      const index = excelRows.indexOf(excel)
      if (index >= 0 && index !== headerRow) dropRow.add(index)
    }
  }

  if (fixes.skipTotalRows) {
    const issue = byKind.get('total_rows') as Extract<StructureIssue, { kind: 'total_rows' }> | undefined
    for (const row of issue?.rows ?? []) {
      if (row === headerRow) continue
      // Ищем строку по содержимому первой ячейки, если индекс устарел.
      if (row >= 0 && row < grid.length) {
        const label = grid[row]!.find((cell) => !isBlankCell(cell))?.trim()
        if (!label) continue
        const index = rows.findIndex((line, at) => at !== headerRow && line.some((cell) => cell.trim() === label) && isTotalRow(line))
        if (index >= 0) dropRow.add(index)
      }
    }
  }

  if (fixes.skipEmptyRows !== false) {
    rows.forEach((line, index) => {
      if (index === headerRow) return
      if (line.every((cell) => isBlankCell(cell))) dropRow.add(index)
    })
  }

  if (dropRow.size > 0) {
    rows = rows.filter((_, index) => !dropRow.has(index))
    excelRows = excelRows.filter((_, index) => !dropRow.has(index))
    // headerRow остаётся 0 после среза «до заголовка»; если удалили строки выше — сдвинем.
    if (headerRow > 0) {
      const shifted = [...dropRow].filter((row) => row < headerRow).length
      headerRow -= shifted
    }
  }

  const dropCol = new Set<number>()
  if (fixes.dropEmptyColumns) {
    const issue = byKind.get('empty_columns') as Extract<StructureIssue, { kind: 'empty_columns' }> | undefined
    for (const column of issue?.columns ?? []) dropCol.add(column)
  }
  if (fixes.dropHiddenColumns) {
    const issue = byKind.get('hidden_columns') as Extract<StructureIssue, { kind: 'hidden_columns' }> | undefined
    for (const column of issue?.columns ?? []) dropCol.add(column)
  }
  if (dropCol.size > 0) {
    rows = rows.map((line) => line.filter((_, column) => !dropCol.has(column)))
  }

  // Хвосты пустых строк.
  while (rows.length > 0 && rows[rows.length - 1]!.every((cell) => isBlankCell(cell))) rows.pop()
  return rows
}

/** Сколько структурных проблем ещё открыто. */
export function openStructureCount(issues: readonly StructureIssue[], fixes: StructureFixes): number {
  const resolved = fixes.resolved ?? {}
  return issues.filter((issue) => !resolved[issue.kind]).length
}
