import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import {
  clipboardText,
  clipboardValue,
  draftIsEmpty,
  groupEditorCells,
  parseEditorValue,
  parseTsv,
  pasteCellErrorBanner,
  pasteRowsToast,
  planGridPaste,
  snapshotDeletedRow,
  toTsv,
} from './table-editor-values'

const field = (type: Field['type'], id = 'f', options: Record<string, unknown> = {}) =>
  ({ id, tableId: 't', name: id, type, options: normalizeFieldOptions(type, options), description: null, position: 'a0' }) as Field

describe('spreadsheet clipboard values', () => {
  it('round trips quoted multiline TSV without adding an empty last record', () => {
    const values = [['Название', 'Текст с\tтабуляцией'], ['Строка\nвторая', 'Он сказал "да"']]
    expect(parseTsv(toTsv(values) + '\r\n')).toEqual(values)
    expect(() => parseTsv('"не закрыто')).toThrow('кавычки')
  })

  it('accepts Russian numbers and refuses malformed numbers instead of clearing them', () => {
    expect(parseEditorValue(field('number'), '1 234,50')).toBe(1234.5)
    expect(() => parseEditorValue(field('number'), 'не число')).toThrow('число')
  })

  it('normalizes Russian phone numbers on paste and leaves plain text alone', () => {
    expect(parseEditorValue(field('phone'), '8 (900) 111-22-33')).toBe('+7 900 111-22-33')
    expect(clipboardValue(field('phone'), '+70001112233', {})).toBe('+7 000 111-22-33')
    expect(parseEditorValue(field('text'), '+70001112233')).toBe('+70001112233')
  })

  it('accepts Russian DD.MM.YYYY dates and datetimes for paste', () => {
    const date = field('date', 'when')
    const datetime = field('datetime', 'at')
    expect(clipboardValue(date, '14.03.2026', {})).toBe('2026-03-13T21:00:00.000Z')
    expect(clipboardValue(datetime, '14.03.2026 09:30', {})).toBe('2026-03-14T06:30:00.000Z')
    expect(clipboardValue(date, '', {})).toBeNull()
    expect(() => clipboardValue(date, '32.13.2026', {})).toThrow('Проверьте значение')
  })

  it('accepts checkbox да/1/true and status names', () => {
    const paid = field('checkbox', 'paid')
    const status = field('single_select', 'status', {
      choices: [
        { id: 'new', name: 'Новая', color: 'red' },
        { id: 'done', name: 'Готово', color: 'green' },
      ],
    })
    expect(clipboardValue(paid, 'да', {})).toBe(true)
    expect(clipboardValue(paid, '1', {})).toBe(true)
    expect(clipboardValue(paid, 'true', {})).toBe(true)
    expect(clipboardValue(paid, 'нет', {})).toBe(false)
    expect(clipboardValue(status, 'Новая', {})).toBe('new')
    expect(clipboardValue(status, 'готово', {})).toBe('done')
  })

  it('maps member paste by name or email when people are provided', () => {
    const member = field('member', 'owner', { allowMultiple: false })
    const people = [
      { id: 'u1', name: 'Анна', email: 'anna@example.com' },
      { id: 'u2', name: 'Павел', email: 'pavel@example.com' },
    ]
    expect(clipboardValue(member, 'Анна', {}, people)).toEqual(['u1'])
    expect(clipboardValue(member, 'pavel@example.com', {}, people)).toEqual(['u2'])
    expect(clipboardValue(member, '', {}, people)).toEqual([])
    expect(() => clipboardValue(member, 'Нет такого', {}, people)).toThrow('нет участника')
  })

  it('maps visible relation and choice labels to stable IDs and rejects ambiguity', () => {
    const relation = field('relation', 'r', { tableId: 'products', allowMultiple: false })
    const titles = { products: [{ id: 'p1', title: 'Блокнот' }] }
    expect(clipboardValue(relation, 'Блокнот', titles)).toEqual(['p1'])
    expect(clipboardText(relation, ['p1'], titles)).toBe('Блокнот')
    expect(() => clipboardValue(relation, 'Блокнот', { products: [...titles.products, { id: 'p2', title: 'Блокнот' }] })).toThrow('несколько')
    expect(() => clipboardValue(relation, 'Нет товара', titles)).toThrow('нет варианта')
  })

  it('plans the whole rectangle, grows missing rows, and soft-fails invalid cells', () => {
    const rows = [
      { id: 'r1', position: 'a0', data: { name: 'Первый', price: 5 } },
      { id: 'r2', position: 'a1', data: { name: 'Второй', price: 7 } },
    ]
    const fields = [field('text', 'name'), field('number', 'price')]
    const plan = planGridPaste([['Новый', '12,5'], ['Другой', '8']], rows, fields, 0, 0, {})
    expect(groupEditorCells(plan.cells, plan.creates)).toEqual([
      { id: 'r1', data: { name: 'Новый', price: 12.5 }, base: { name: 'Первый', price: 5 } },
      { id: 'r2', data: { name: 'Другой', price: 8 }, base: { name: 'Второй', price: 7 } },
    ])
    expect(plan.errors).toEqual([])
    expect(plan.rowCount).toBe(2)

    const soft = planGridPaste([['Новый', '12'], ['Другой', 'ошибка']], rows, fields, 0, 0, {})
    expect(soft.errors).toHaveLength(1)
    expect(soft.errors[0]).toMatchObject({ rowId: 'r2', fieldId: 'price', raw: 'ошибка', message: expect.stringContaining('число') })
    expect(pasteCellErrorBanner(2, soft.errors[0]!.message)).toBe('Строка 2: в поле «price» нужно число')
    expect(soft.cells).toEqual([
      { rowId: 'r1', fieldId: 'name', value: 'Новый', base: 'Первый' },
      { rowId: 'r1', fieldId: 'price', value: 12, base: 5 },
      { rowId: 'r2', fieldId: 'name', value: 'Другой', base: 'Второй' },
    ])

    const grown = planGridPaste([['1'], ['2'], ['3']], rows, fields, 0, 0, {})
    expect(grown.creates).toHaveLength(1)
    expect(grown.creates[0]).toMatchObject({ afterRowId: 'r2', data: { name: '3' } })
    expect(grown.cells.map(cell => cell.value)).toEqual(['1', '2', '3'])
    expect(grown.rowCount).toBe(3)
    expect(groupEditorCells(grown.cells, grown.creates).some(write => write.create && write.id === grown.creates[0]!.id)).toBe(true)

    expect(() => planGridPaste([['a', 'b', 'c']], rows, fields, 0, 0, {})).toThrow('пределы')
  })

  it('fills a selected rectangle from one value and blocks computed targets', () => {
    const rows = [{ id: 'r1', position: 'a0', data: {} }, { id: 'r2', position: 'a1', data: {} }]
    expect(planGridPaste([['9']], rows, [field('number')], 0, 0, {}, { rows: 2, columns: 1 }).cells.map(cell => cell.value)).toEqual([9, 9])
    expect(() => planGridPaste([['9']], rows, [field('formula', 'total', { expression: '1+1' })], 0, 0, {})).toThrow('автоматически')
  })

  it('formats paste row toast plurals', () => {
    expect(pasteRowsToast(1)).toBe('Вставлено 1 строка')
    expect(pasteRowsToast(2)).toBe('Вставлено 2 строки')
    expect(pasteRowsToast(5)).toBe('Вставлено 5 строк')
    expect(pasteRowsToast(21)).toBe('Вставлено 21 строка')
    expect(pasteRowsToast(112)).toBe('Вставлено 112 строк')
  })

  it('treats blank drafts and unchecked checkboxes as empty', () => {
    const fields = [field('text', 'name'), field('checkbox', 'paid'), field('relation', 'items', { tableId: 't', allowMultiple: true })]
    expect(draftIsEmpty({ id: 'n', position: 'a0', data: { paid: false, items: [] } }, fields)).toBe(true)
    expect(draftIsEmpty({ id: 'n', position: 'a0', data: { name: 'Есть', paid: false } }, fields)).toBe(false)
    expect(draftIsEmpty({ id: 'n', position: 'a0', data: { paid: true } }, fields)).toBe(false)
  })

  it('snapshots a deleted row with the previous neighbour for restore', () => {
    const rows = [
      { id: 'r1', position: 'a0', version: 3, data: { name: 'Первый' } },
      { id: 'r2', position: 'a1', version: 4, data: { name: 'Второй' } },
    ]
    expect(snapshotDeletedRow(rows, 'r2')).toEqual({
      id: 'r2',
      data: { name: 'Второй' },
      position: 'a1',
      version: 4,
      afterRowId: 'r1',
    })
    expect(snapshotDeletedRow(rows, 'r1')?.afterRowId).toBeUndefined()
    expect(snapshotDeletedRow(rows, 'missing')).toBeNull()
  })
})
