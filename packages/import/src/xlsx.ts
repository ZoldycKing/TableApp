import type { Workbook, Worksheet } from 'exceljs'
import type { ErrorCell, PendingFormulaCell } from './apply-fixes'
import { looksLikeHeader } from './build'
import { formatAddress } from './excel-eval'
import { detectStructure, type StructureIssue, type StructureMeta } from './structure'

/**
 * Чтение XLSX.
 *
 * Разбирается на сервере: библиотеки для Excel тянут за собой узловые модули,
 * и в браузерной сборке это оборачивается полифилами ради одной страницы.
 * Результат — та же таблица строк, что даёт парсер CSV, поэтому дальше
 * определение типов и построение полей работают без изменений.
 *
 * Здесь же проходит главная граница честности импорта. Раньше лист, который
 * не помещался в потолок, молча обрезался: человек получал таблицу, выглядящую
 * законченной, и узнавал о пропаже строк спустя недели. Теперь лист
 * либо читается целиком, либо не читается вовсе и говорит, почему: сколько
 * в нём строк, сколько колонок и что именно превышено.
 *
 * Формулы без сохранённого результата и ошибки вычисления больше не
 * блокируют лист: их чинят на шаге «Листы». Считать Excel целиком мы
 * по-прежнему не обещаем — только простой безопасный вычислитель и ручной ввод.
 */

export type SheetLimits = { rows: number; columns: number }

export const SHEET_LIMITS: SheetLimits = { rows: 20_000, columns: 200 }

/**
 * Запас строк, которые читаем сверх потолка, прежде чем признать лист
 * заведомо превышающим его. Нужен из-за пустых строк внутри данных: данными
 * они не считаются, но место в решётке занимают.
 */
const HEADROOM = 5_000

/** Сколько адресов проблемных ячеек показываем: список должен помещаться в глаз. */
const SAMPLE = 5

/** Почему лист нельзя импортировать. Числа — чтобы человек понял масштаб. */
export type SheetBlocker =
  | { kind: 'empty' }
  | { kind: 'rows'; found: number; limit: number }
  | { kind: 'columns'; found: number; limit: number }
  | { kind: 'missing' }
  | { kind: 'unreadable'; message: string }

/** Что стоит знать до импорта, но импорту не мешает. */
export type SheetNote =
  | { kind: 'errors'; count: number; cells: string[] }
  | { kind: 'formulas'; count: number; cells: string[] }
  | { kind: 'header_only'; columns: number; names: string[] }

export type SheetInfo = {
  name: string
  /** Обычный «Скрыть» в Excel. Такой лист не выбирается сам, но импортируется. */
  hidden: boolean
  /** Строк данных без строки заголовков. */
  rows: number
  columns: number
  /** Первая строка, если она похожа на заголовки: по ней узнают лист в списке. */
  header: string[]
  blockers: SheetBlocker[]
  notes: SheetNote[]
  /** Формулы без сохранённого значения — чинятся в интерфейсе. */
  pendingFormulas: PendingFormulaCell[]
  /** Ячейки с ошибкой вычисления. */
  errorCells: ErrorCell[]
  /** Каталог B: структура листа (заголовки, пустые ряды, итоги…). */
  structure: StructureIssue[]
  /** Метаданные Excel для применения структурных правок. */
  structureMeta: StructureMeta
}

export type SheetGrid = {
  name: string
  /** Пусто, если лист заблокирован: половина листа хуже, чем ничего. */
  grid: string[][]
  info: SheetInfo
}

async function openWorkbook(bytes: Uint8Array): Promise<Workbook> {
  const excel = await import('exceljs')
  const WorkbookConstructor = excel.Workbook ?? excel.default.Workbook
  const workbook = new WorkbookConstructor()
  await workbook.xlsx.load(toArrayBuffer(bytes))
  return workbook
}

/**
 * Листы книги, пригодные к показу.
 *
 * `veryHidden` не показываем: такой лист прячут из самого Excel, и это почти
 * всегда служебная кухня книги, а не данные. Обычный скрытый лист остаётся
 * в списке — его прячут от глаз, а не от импорта.
 */
function sheetsOf(workbook: Workbook): Worksheet[] {
  return workbook.worksheets.filter((sheet) => sheet.state !== 'veryHidden')
}

function emptyInfo(name: string, hidden: boolean, blockers: SheetBlocker[]): SheetInfo {
  return {
    name,
    hidden,
    rows: 0,
    columns: 0,
    header: [],
    blockers,
    notes: [],
    pendingFormulas: [],
    errorCells: [],
    structure: [],
    structureMeta: {},
  }
}

/** Что в книге: по листу на строку, без чтения данных в память. */
export async function inspectWorkbook(
  bytes: Uint8Array,
  limits: SheetLimits = SHEET_LIMITS,
): Promise<SheetInfo[]> {
  const workbook = await openWorkbook(bytes)
  const sheets = sheetsOf(workbook)
  if (sheets.length === 0) throw new Error('В книге нет ни одного листа')
  return sheets.map((sheet) => describe(sheet, false, limits).info)
}

/**
 * Строки названных листов. Без имён — все листы книги.
 *
 * Заблокированный лист возвращается с пустой решёткой и своими причинами:
 * решение «не импортировать» принимает вызывающий, а не парсер, но обрезанных
 * данных он от парсера не получит никогда.
 */
export async function readSheets(
  bytes: Uint8Array,
  names?: readonly string[],
  limits: SheetLimits = SHEET_LIMITS,
): Promise<SheetGrid[]> {
  const workbook = await openWorkbook(bytes)
  const sheets = sheetsOf(workbook)
  if (sheets.length === 0) throw new Error('В книге нет ни одного листа')

  if (!names) return sheets.map((sheet) => describe(sheet, true, limits))

  return names.map((name) => {
    const sheet = sheets.find((candidate) => candidate.name === name)
    if (!sheet) {
      return {
        name,
        grid: [],
        info: emptyInfo(name, false, [{ kind: 'missing' }]),
      }
    }
    return describe(sheet, true, limits)
  })
}

/** Один лист: числа, причины и — если он пригоден — сами строки. */
function describe(sheet: Worksheet, materialize: boolean, limits: SheetLimits): SheetGrid {
  const name = sheet.name
  const hidden = sheet.state === 'hidden'

  let scan: Scan
  try {
    scan = scanSheet(sheet, materialize, limits)
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'не удалось прочитать'
    return {
      name,
      grid: [],
      info: emptyInfo(name, hidden, [{ kind: 'unreadable', message }]),
    }
  }

  const first = scan.grid[0] ?? scan.firstRow
  const hasHeader = first.length > 0 && looksLikeHeader(first)
  const rows = Math.max(scan.filled - (hasHeader ? 1 : 0), 0)
  const fullyEmpty = scan.filled === 0

  const blockers: SheetBlocker[] = []
  // Совсем пустой лист — не ошибка в красном, а пропуск. Блокер оставляем,
  // чтобы флажок был выключен, а UI уберёт его в «Пропущено».
  if (fullyEmpty) blockers.push({ kind: 'empty' })
  // `truncated` означает «строк столько, что мы перестали их читать»: для
  // человека это то же самое превышение, и число у нас точное — счёт шёл
  // по всему листу, а не по прочитанной части.
  if (rows > limits.rows || scan.truncated) {
    blockers.push({ kind: 'rows', found: rows, limit: limits.rows })
  }
  if (scan.columns > limits.columns) {
    blockers.push({ kind: 'columns', found: scan.columns, limit: limits.columns })
  }

  const notes: SheetNote[] = []
  if (!fullyEmpty && rows === 0 && hasHeader) {
    notes.push({ kind: 'header_only', columns: scan.columns, names: first })
  }
  if (scan.formulas.length > 0) {
    notes.push({
      kind: 'formulas',
      count: scan.formulas.length,
      cells: scan.formulas.slice(0, SAMPLE).map((cell) => cell.address),
    })
  }
  if (scan.errors.length > 0) {
    notes.push({
      kind: 'errors',
      count: scan.errors.length,
      cells: scan.errors.slice(0, 3).map((cell) => `${cell.address}: ${cell.error}`),
    })
  }

  const hard = blockers.some((blocker) => blocker.kind !== 'empty') || fullyEmpty
  const grid = hard ? [] : shape(scan.grid, scan.columns)
  // На осмотре решётки ещё нет — структуру смотрим по короткому preview.
  const structureGrid = materialize ? grid : shape(scan.preview, scan.columns)
  const structureMeta: StructureMeta = {
    ...scan.meta,
    excelRows: hard
      ? []
      : (materialize ? scan.meta.excelRows?.slice(0, grid.length) : scan.meta.excelRows?.slice(0, structureGrid.length)),
  }
  const structure = hard || fullyEmpty ? [] : detectStructure(structureGrid, structureMeta)

  const info: SheetInfo = {
    name,
    hidden,
    rows,
    columns: scan.columns,
    header: hasHeader ? first : [],
    blockers,
    notes,
    pendingFormulas: scan.formulas,
    errorCells: scan.errors,
    structure,
    structureMeta,
  }

  // Жёсткие блокеры — без решётки. Формулы и шапка без строк решётку отдают:
  // их чинят и создают пустую таблицу уже в интерфейсе.
  return { name, grid, info }
}

type Scan = {
  grid: string[][]
  /** Первая строка листа — нужна и тогда, когда решётку не собирали. */
  firstRow: string[]
  /**
   * Короткий превью-фрагмент для детекции структуры на шаге осмотра,
   * когда полную решётку ещё не собираем.
   */
  preview: string[][]
  /** Непустых строк всего, включая строку заголовков. */
  filled: number
  columns: number
  formulas: PendingFormulaCell[]
  errors: ErrorCell[]
  truncated: boolean
  meta: StructureMeta
}

/** Сколько строк хватает, чтобы увидеть шапку, итоги и вторую таблицу. */
const STRUCTURE_PREVIEW_ROWS = 40

/**
 * Один проход по листу.
 *
 * Считает всегда, собирает строки — только когда попросили. Порядок именно
 * такой: число строк должно быть правдой и для листа, который мы отказываемся
 * читать, иначе в отказе нечего показать.
 */
function scanSheet(sheet: Worksheet, materialize: boolean, limits: SheetLimits): Scan {
  const ceiling = limits.rows + HEADROOM
  const grid: string[][] = []
  const preview: string[][] = []
  let firstRow: string[] = []
  let filled = 0
  let columns = 0
  let truncated = false
  const formulas: PendingFormulaCell[] = []
  const errors: ErrorCell[] = []
  /** Номера Excel-строк, попавших в решётку: адрес правки = реальная ячейка. */
  const excelRows: number[] = []
  const previewExcelRows: number[] = []
  const hiddenRows: number[] = []
  const hiddenColumns = new Set<number>()

  sheet.eachRow({ includeEmpty: true }, (row) => {
    const excelRow = Number(row.number)
    const width = row.cellCount
    const line: string[] = []
    let hasValue = false

    if (row.hidden) hiddenRows.push(excelRow)

    for (let index = 1; index <= width; index += 1) {
      const cell = row.getCell(index)
      const raw = cell.value
      const state = formulaState(raw)
      const formula = formulaText(raw)
      const address = cell.address || formatAddress(index, excelRow)

      if (state === 'missing' && formulas.length < MAX_TRACK) {
        formulas.push({ address, formula, row: excelRow, col: index })
      } else if (state === 'error' && errors.length < MAX_TRACK) {
        errors.push({
          address,
          error: errorText(raw),
          formula,
          row: excelRow,
          col: index,
        })
      }

      const text = cellText(raw)
      line.push(text)

      // Формула без результата — это данные, которых мы не получили. Считать
      // такую ячейку пустой значит занизить размер листа и потерять колонку.
      if (text !== '' || state === 'missing') {
        hasValue = true
        if (index > columns) columns = index
      }
    }

    if (hasValue) filled += 1
    if (firstRow.length === 0 && line.length > 0) firstRow = line
    if (preview.length < STRUCTURE_PREVIEW_ROWS) {
      preview.push(line)
      previewExcelRows.push(excelRow)
    }
    if (!materialize) return
    if (grid.length < ceiling) {
      grid.push(line)
      excelRows.push(excelRow)
    } else truncated = true
  })

  // Скрытые колонки: exceljs хранит признак на Column.
  const columnCount = Math.max(columns, sheet.columnCount || 0)
  for (let index = 1; index <= columnCount; index += 1) {
    try {
      if (sheet.getColumn(index).hidden) hiddenColumns.add(index)
    } catch {
      // Колонки без ячеек иногда нет в модели — это не скрытие.
    }
  }

  const merges = Array.isArray(sheet.model?.merges)
    ? sheet.model.merges.map(String)
    : []

  // После сборки решётки адреса формул должны указывать на индекс в grid,
  // если Excel-строки шли с пропусками. Для обычных книг row совпадает.
  remapIssues(formulas, excelRows)
  remapIssues(errors, excelRows)

  const meta: StructureMeta = {
    merges,
    hiddenRows,
    hiddenColumns: [...hiddenColumns],
    excelRows: materialize ? excelRows : previewExcelRows,
  }

  return { grid, preview, firstRow, filled, columns, formulas, errors, truncated, meta }
}

const MAX_TRACK = 5_000

function remapIssues(
  items: Array<{ row: number; col: number }>,
  excelRows: readonly number[],
) {
  if (excelRows.length === 0) return
  // Адрес для человека остаётся Excel-ным; row/col переводим в индекс решётки.
  const indexByExcel = new Map(excelRows.map((excel, index) => [excel, index + 1]))
  for (const item of items) {
    const mapped = indexByExcel.get(item.row)
    if (mapped !== undefined) item.row = mapped
  }
}

/**
 * Решётка под общую ширину: ровно столько колонок, сколько занято данными.
 *
 * Пустые хвосты не нужны: Excel помечает использованными тысячи пустых ячеек
 * после единственной правки, и без обрезки в таблице появлялись бы «Колонка 7»
 * и десяток пустых строк в конце.
 */
function shape(grid: readonly string[][], width: number): string[][] {
  const shaped = grid.map((row) => {
    const line = row.slice(0, width)
    while (line.length < width) line.push('')
    return line
  })
  while (shaped.length > 0 && shaped[shaped.length - 1]!.every((value) => value === '')) shaped.pop()
  return shaped
}

/**
 * Что с формулой в ячейке.
 *
 * Excel хранит в файле и выражение, и посчитанное значение. Значение
 * появляется при сохранении из Excel — но книга, собранная выгрузкой из чужой
 * программы, часто содержит только выражение.
 */
function formulaState(value: unknown): 'none' | 'ok' | 'missing' | 'error' {
  if (value === null || typeof value !== 'object') return 'none'
  const record = value as Record<string, unknown>

  if ('error' in record) return 'error'
  if (!('formula' in record) && !('sharedFormula' in record)) return 'none'

  const result = record.result
  if (result === undefined || result === null) return 'missing'
  if (typeof result === 'object' && result !== null && 'error' in (result as Record<string, unknown>)) return 'error'
  return 'ok'
}

function formulaText(value: unknown): string {
  if (value === null || typeof value !== 'object') return ''
  const record = value as Record<string, unknown>
  if (typeof record.formula === 'string') return record.formula
  if (typeof record.sharedFormula === 'string') return record.sharedFormula
  return ''
}

function errorText(value: unknown): string {
  if (value === null || typeof value !== 'object') return ''
  const record = value as Record<string, unknown>
  if ('error' in record) return String(record.error)
  if (typeof record.result === 'object' && record.result !== null && 'error' in (record.result as object)) {
    return String((record.result as { error: unknown }).error)
  }
  return cellText(value)
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}

/**
 * Значение ячейки строкой — в том виде, в котором его потом узнает
 * определение типов: дата как ДД.ММ.ГГГГ, число с точкой, «да» и «нет»
 * для логических. Формула отдаёт посчитанное значение, а не текст формулы:
 * человеку нужен результат, а не то, как он получен.
 */
export function cellText(value: unknown): string {
  if (value === null || value === undefined) return ''

  if (value instanceof Date) return formatDate(value)
  if (typeof value === 'number') return String(value)
  if (typeof value === 'boolean') return value ? 'да' : 'нет'
  if (typeof value === 'string') return value.trim()

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>

    // Ошибка вычисления: показываем как есть, чтобы её было видно и в таблице.
    if ('error' in record) return String(record.error)
    if ('result' in record) return cellText(record.result)
    if ('text' in record) return cellText(record.text)
    if ('hyperlink' in record) return String(record.hyperlink)
    if (Array.isArray(record.richText)) {
      // Куски склеиваем как есть и обрезаем только целиком: пробел между
      // словами часто и есть граница куска — обрезав каждый, слова слипнутся.
      return record.richText
        .map((part) => String((part as { text?: unknown }).text ?? ''))
        .join('')
        .trim()
    }
    // Формула без сохранённого результата. Пустая строка здесь — не «нет
    // значения», а «значения нет в файле»: его допишут на шаге «Листы».
    if ('formula' in record || 'sharedFormula' in record) return ''
  }

  return String(value)
}

function formatDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0')
  const month = String(date.getUTCMonth() + 1).padStart(2, '0')
  const year = date.getUTCFullYear()
  const time = date.getUTCHours() * 60 + date.getUTCMinutes()

  // Время добавляем, только если оно есть: иначе каждая дата станет «датой
  // со временем» и в таблице появится лишний ноль-ноль.
  if (time === 0 && date.getUTCSeconds() === 0) return `${day}.${month}.${year}`

  const hours = String(date.getUTCHours()).padStart(2, '0')
  const minutes = String(date.getUTCMinutes()).padStart(2, '0')
  return `${day}.${month}.${year} ${hours}:${minutes}`
}
