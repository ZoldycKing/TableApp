import { formatPhone } from '@tableapp/import'
import { dateInstant, fieldTimeZone, isComputed, newId, parseCellValue, type Field } from '@tableapp/schema'
import { cellText, type TitleIndex } from './table-export'
import type { TableRow } from './table-store'

export const MAX_EDITOR_CELLS = 5000
export type EditorCell = { rowId: string; fieldId: string; value: unknown; base: unknown }
export type EditorRowWrite = { id: string; create?: boolean; data: Record<string, unknown>; base?: Record<string, unknown>; afterRowId?: string }
export type EditorResult = { ok: true } | { ok: false; error: string; rowId?: string; fieldId?: string }
export type GridPoint = { rowId: string; fieldId: string }
export type GridBookmark = { anchor: GridPoint | null; focus: GridPoint | null; scrollLeft: number; scrollTop: number }
export type EditorLeaveGuard = { save: () => Promise<boolean>; discard: () => void }
export type PastePerson = { id: string; name: string; email: string }
export type PasteCreate = { id: string; afterRowId?: string; data: Record<string, unknown> }
export type PastePlan = {
  cells: EditorCell[]
  creates: PasteCreate[]
  errors: { rowId: string; fieldId: string; message: string; raw: string }[]
  rowCount: number
}

/** Banner copy for a soft paste error, e.g. «Строка 2: в поле „Сумма“ нужно число». */
export function pasteCellErrorBanner(rowNumber: number, fieldMessage: string): string {
  const body = fieldMessage.replace(/^В /, 'в ').replace(/\.$/, '')
  return `Строка ${rowNumber}: ${body}`
}

export class EditorInputError extends Error {
  constructor(message: string, readonly rowId?: string, readonly fieldId?: string) { super(message) }
}

function rowsWord(count: number): string {
  const tens = count % 100
  const ones = count % 10
  if (tens >= 11 && tens <= 14) return 'строк'
  if (ones === 1) return 'строка'
  if (ones >= 2 && ones <= 4) return 'строки'
  return 'строк'
}

/** Toast copy for a successful multi-row paste. */
export function pasteRowsToast(count: number): string {
  return `Вставлено ${count} ${rowsWord(count)}`
}

/** Excel and Sheets quote multiline cells and escape quotes by doubling them. */
export function parseTsv(text: string): string[][] {
  const rows: string[][] = [[]]
  let cell = '', quoted = false, atStart = true
  const push = () => { rows[rows.length - 1]!.push(cell); cell = ''; atStart = true }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (char === '"') quoted = false
      else cell += char
    } else if (char === '"' && atStart) { quoted = true; atStart = false }
    else if (char === '\t') push()
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++
      push(); rows.push([])
    } else { cell += char; atStart = false }
  }
  if (quoted) throw new EditorInputError('В скопированном тексте не закрыты кавычки.')
  push()
  if (rows.length > 1 && rows[rows.length - 1]!.length === 1 && rows[rows.length - 1]![0] === '' && /[\r\n]$/.test(text)) rows.pop()
  if (rows.reduce((n, row) => n + row.length, 0) > MAX_EDITOR_CELLS) throw new EditorInputError('За один раз можно вставить до 5 000 ячеек.')
  return rows
}

export function toTsv(rows: string[][]): string {
  return rows.map(row => row.map(value => /[\t\r\n"]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value).join('\t')).join('\n')
}

export function parseEditorValue(field: Field, raw: unknown): unknown {
  if (isComputed(field.type)) throw new EditorInputError(`Поле «${field.name}» вычисляется автоматически.`)
  let value = raw
  if (field.type === 'number' && typeof raw === 'string') {
    const normalized = raw.trim().replace(/\s/g, '').replace(',', '.')
    if (!normalized) value = null
    else {
      value = Number(normalized)
      if (!Number.isFinite(value)) throw new EditorInputError(`В поле «${field.name}» нужно число.`)
    }
  }
  if (field.type === 'phone' && typeof raw === 'string') {
    const trimmed = raw.trim()
    value = trimmed ? formatPhone(trimmed) : null
  }
  try { return parseCellValue(field, value === '' ? null : value) }
  catch { throw new EditorInputError(`Проверьте значение поля «${field.name}».`) }
}

function optionId(raw: string, options: { id: string; title: string }[], name: string): string {
  const exact = options.find(option => option.id === raw)
  if (exact) return exact.id
  const matches = options.filter(option => option.title.trim().toLocaleLowerCase('ru-RU') === raw.trim().toLocaleLowerCase('ru-RU'))
  if (matches.length !== 1) throw new EditorInputError(matches.length ? `В поле «${name}» несколько вариантов «${raw}». Выберите запись в ячейке.` : `В поле «${name}» нет варианта «${raw}».`)
  return matches[0]!.id
}

function personId(raw: string, people: PastePerson[], name: string): string {
  const exact = people.find(person => person.id === raw)
  if (exact) return exact.id
  const needle = raw.trim().toLocaleLowerCase('ru-RU')
  const matches = people.filter(person => {
    const label = person.name.trim().toLocaleLowerCase('ru-RU')
    const email = person.email.trim().toLocaleLowerCase('ru-RU')
    return label === needle || email === needle
  })
  if (matches.length !== 1) throw new EditorInputError(matches.length ? `В поле «${name}» несколько участников «${raw}». Выберите запись в ячейке.` : `В поле «${name}» нет участника «${raw}».`)
  return matches[0]!.id
}

/** DD.MM.YYYY or DD.MM.YYYY HH:MM → ISO via wall-clock helpers. */
function russianDateValue(field: Field, raw: string): string | null | undefined {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/.exec(raw.trim())
  if (!match) return undefined
  const day = Number(match[1]), month = Number(match[2]), year = Number(match[3])
  const hour = match[4] !== undefined ? Number(match[4]) : undefined
  const minute = match[5] !== undefined ? Number(match[5]) : undefined
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const check = new Date(`${date}T12:00:00Z`)
  if (!Number.isFinite(check.getTime()) || check.toISOString().slice(0, 10) !== date) return null
  if (hour !== undefined && (hour > 23 || minute! > 59)) return null
  const zone = fieldTimeZone(field)
  const civil = hour === undefined ? date : `${date}T${String(hour).padStart(2, '0')}:${String(minute!).padStart(2, '0')}`
  const instant = dateInstant(civil, zone)
  return instant === null ? null : new Date(instant).toISOString()
}

export function clipboardValue(field: Field, text: string, titles: TitleIndex, people?: PastePerson[]): unknown {
  if (isComputed(field.type)) throw new EditorInputError(`Поле «${field.name}» вычисляется автоматически.`)
  const raw = text.trim()
  if (field.type === 'image' || field.type === 'attachment') throw new EditorInputError(`Файлы в поле «${field.name}» добавляются через ячейку.`)
  if (field.type === 'checkbox') {
    if (['', 'нет', 'false', '0'].includes(raw.toLocaleLowerCase('ru-RU'))) return false
    if (['да', 'true', '1'].includes(raw.toLocaleLowerCase('ru-RU'))) return true
    throw new EditorInputError(`В поле «${field.name}» укажите «Да» или «Нет».`)
  }
  if (field.type === 'date' || field.type === 'datetime') {
    if (!raw) return null
    const russian = russianDateValue(field, raw)
    if (russian !== undefined) {
      if (russian === null) throw new EditorInputError(`Проверьте значение поля «${field.name}».`)
      return russian
    }
    return parseEditorValue(field, text)
  }
  if (field.type === 'single_select') return raw ? optionId(raw, field.options.choices.map(c => ({ id: c.id, title: c.name })), field.name) : null
  if (field.type === 'member') {
    const ids = raw ? [...new Set(raw.split(';').map(value => personId(value.trim(), people ?? [], field.name)))] : []
    return parseEditorValue(field, ids)
  }
  if (field.type === 'multi_select' || field.type === 'relation') {
    const options = field.type === 'relation' ? titles[field.options.tableId] ?? [] : field.options.choices.map(c => ({ id: c.id, title: c.name }))
    const ids = raw ? [...new Set(raw.split(';').map(value => optionId(value.trim(), options, field.name)))] : []
    return parseEditorValue(field, ids)
  }
  return parseEditorValue(field, text)
}

export function clipboardText(field: Field, value: unknown, titles: TitleIndex): string {
  if (field.type === 'relation' || field.type === 'multi_select') {
    const options = field.type === 'relation' ? titles[field.options.tableId] ?? [] : field.options.choices.map(c => ({ id: c.id, title: c.name }))
    return (Array.isArray(value) ? value : []).map(id => options.find(option => option.id === id)?.title ?? String(id)).join('; ')
  }
  if (field.type === 'checkbox') return value ? 'Да' : 'Нет'
  return cellText(field, value, titles)
}

export function planGridPaste(
  matrix: string[][],
  rows: TableRow[],
  fields: Field[],
  top: number,
  left: number,
  titles: TitleIndex,
  fill?: { rows: number; columns: number },
  people?: PastePerson[],
): PastePlan {
  const single = matrix.length === 1 && matrix[0]?.length === 1
  const height = single && fill ? fill.rows : matrix.length
  const width = single && fill ? fill.columns : Math.max(...matrix.map(row => row.length), 0)
  if (height * width > MAX_EDITOR_CELLS) throw new EditorInputError('За один раз можно вставить до 5 000 ячеек.')
  if (top < 0 || left < 0 || left + width > fields.length) {
    throw new EditorInputError('Диапазон выходит за пределы таблицы. Добавьте нужные строки или поля перед вставкой.')
  }
  for (let c = 0; c < width; c++) {
    const field = fields[left + c]!
    if (isComputed(field.type)) throw new EditorInputError(`Поле «${field.name}» вычисляется автоматически.`)
  }

  const targetRows: TableRow[] = []
  const creates: PasteCreate[] = []
  let previousId = top > 0 ? rows[top - 1]?.id : undefined
  for (let r = 0; r < height; r++) {
    const existing = rows[top + r]
    if (existing) {
      targetRows.push(existing)
      previousId = existing.id
      continue
    }
    const id = newId('row')
    const create: PasteCreate = { id, data: {}, ...(previousId ? { afterRowId: previousId } : {}) }
    creates.push(create)
    targetRows.push({ id, position: '', data: {} })
    previousId = id
  }

  const cells: EditorCell[] = []
  const errors: PastePlan['errors'] = []
  const createById = new Map(creates.map(create => [create.id, create]))
  for (let r = 0; r < height; r++) for (let c = 0; c < width; c++) {
    const row = targetRows[r]!, field = fields[left + c]!
    const text = single ? matrix[0]![0]! : matrix[r]?.[c] ?? ''
    try {
      const value = clipboardValue(field, text, titles, people)
      cells.push({ rowId: row.id, fieldId: field.id, value, base: row.data[field.id] ?? null })
      const create = createById.get(row.id)
      if (create) create.data[field.id] = value
    } catch (error) {
      errors.push({
        rowId: row.id,
        fieldId: field.id,
        raw: text,
        message: error instanceof Error ? error.message : 'Проверьте значение.',
      })
    }
  }
  return { cells, creates, errors, rowCount: height }
}

export function groupEditorCells(cells: EditorCell[], creates: PasteCreate[] = []): EditorRowWrite[] {
  const rows = new Map<string, EditorRowWrite>()
  for (const create of creates) {
    rows.set(create.id, { id: create.id, create: true, data: { ...create.data }, afterRowId: create.afterRowId })
  }
  for (const cell of cells) {
    const row = rows.get(cell.rowId) ?? { id: cell.rowId, data: {}, base: {} }
    row.data[cell.fieldId] = cell.value
    if (!row.create) {
      row.base ??= {}
      row.base[cell.fieldId] = cell.base
    }
    rows.set(cell.rowId, row)
  }
  return [...rows.values()]
}

/** True when a draft has no user-entered values (only blank / unchecked checkbox defaults). */
export function draftIsEmpty(row: TableRow, fields: readonly Field[]): boolean {
  for (const field of fields) {
    if (isComputed(field.type)) continue
    const value = row.data[field.id]
    if (field.type === 'checkbox') {
      if (value === true) return false
      continue
    }
    if (value == null || value === '' || value === false) continue
    if (Array.isArray(value) && value.length === 0) continue
    return false
  }
  return true
}

export type DeletedRowSnapshot = {
  id: string
  data: Record<string, unknown>
  position: string
  version?: number
  afterRowId?: string
}

/** Capture a row and its insert position so delete can be undone. */
export function snapshotDeletedRow(rows: readonly TableRow[], rowId: string): DeletedRowSnapshot | null {
  const index = rows.findIndex(row => row.id === rowId)
  if (index < 0) return null
  const row = rows[index]!
  return {
    id: row.id,
    data: { ...row.data },
    position: row.position,
    version: row.version,
    afterRowId: index > 0 ? rows[index - 1]!.id : undefined,
  }
}
