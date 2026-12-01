import { readFile } from 'node:fs/promises'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  applyStructureFixes,
  detectStructure,
  openStructureCount,
  recommendedStructureFixes,
  structureIssueAction,
  structureIssueText,
} from './structure'
import { readSheets } from './xlsx'

beforeAll(async () => {
  await import('exceljs')
}, 30_000)

const structureBook = async () =>
  new Uint8Array(await readFile(new URL('../fixtures/structure.xlsx', import.meta.url)))

describe('detectStructure · каталог B', () => {
  it('пустые и дублирующиеся заголовки', () => {
    const issues = detectStructure([
      ['Товар', 'Товар', ''],
      ['Гвозди', 'Шурупы', '1'],
    ])
    expect(issues.some((issue) => issue.kind === 'duplicate_headers')).toBe(true)
    expect(issues.some((issue) => issue.kind === 'empty_headers')).toBe(true)
  })

  it('многострочный заголовок', () => {
    const issues = detectStructure([
      ['Группа', 'Метрика'],
      ['Подгруппа', 'Ед.'],
      ['A', '1'],
    ])
    expect(issues.some((issue) => issue.kind === 'multiline_header')).toBe(true)
  })

  it('строка итогов и пустые строки', () => {
    const issues = detectStructure([
      ['Товар', 'Сумма'],
      ['Гвозди', '10'],
      ['', ''],
      ['Итого', '10'],
    ])
    expect(issues.find((issue) => issue.kind === 'empty_rows')).toMatchObject({ count: 1 })
    expect(issues.some((issue) => issue.kind === 'total_rows')).toBe(true)
  })

  it('несколько таблиц на листе', () => {
    const issues = detectStructure([
      ['A', 'B'],
      ['1', '2'],
      ['', ''],
      ['X', 'Y'],
      ['3', '4'],
    ])
    const multi = issues.find((issue) => issue.kind === 'multi_table')
    expect(multi?.kind).toBe('multi_table')
    if (multi?.kind === 'multi_table') expect(multi.tables).toHaveLength(2)
  })

  it('выбор строки заголовка, если первая — не шапка', () => {
    const issues = detectStructure([
      ['Отчёт за март', '', ''],
      ['Товар', 'Кол-во', 'Цена'],
      ['Гвозди', '10', '5'],
    ])
    expect(issues.some((issue) => issue.kind === 'header_pick')).toBe(true)
  })

  it('скрытые строки/колонки и объединения из meta', () => {
    const issues = detectStructure(
      [
        ['A', 'B'],
        ['1', '2'],
        ['3', '4'],
      ],
      {
        merges: ['A1:B1'],
        hiddenRows: [2],
        hiddenColumns: [2],
        excelRows: [1, 2, 3],
      },
    )
    expect(issues.some((issue) => issue.kind === 'merged_cells')).toBe(true)
    expect(issues.some((issue) => issue.kind === 'hidden_rows')).toBe(true)
    expect(issues.some((issue) => issue.kind === 'hidden_columns')).toBe(true)
  })

  it('каждая проблема имеет текст и рекомендуемое действие', () => {
    const issues = detectStructure([
      ['Товар', 'Товар', ''],
      ['Гвозди', 'Шурупы', ''],
      ['', '', ''],
      ['Итого', '1', ''],
    ])
    for (const issue of issues) {
      expect(structureIssueText(issue).length).toBeGreaterThan(5)
      expect(structureIssueAction(issue).length).toBeGreaterThan(3)
    }
  })
})

describe('applyStructureFixes', () => {
  it('рекомендованные правки закрывают открытые проблемы', () => {
    const grid = [
      ['Товар', 'Товар', ''],
      ['Гвозди', 'Шурупы', ''],
      ['', '', ''],
      ['Итого', '10', ''],
    ]
    const issues = detectStructure(grid)
    const fixes = recommendedStructureFixes(issues)
    expect(openStructureCount(issues, fixes)).toBe(0)
    const next = applyStructureFixes(grid, issues, fixes)
    expect(next[0]?.[0]).toBe('Товар')
    expect(next[0]?.[1]).toMatch(/Товар/)
    expect(next.some((row) => row[0] === 'Итого')).toBe(false)
    expect(next.every((row) => row.some((cell) => cell.trim() !== ''))).toBe(true)
  })

  it('взять первую таблицу отбрасывает вторую', () => {
    const grid = [
      ['A', 'B'],
      ['1', '2'],
      ['', ''],
      ['X', 'Y'],
      ['3', '4'],
    ]
    const issues = detectStructure(grid)
    const next = applyStructureFixes(grid, issues, recommendedStructureFixes(issues))
    expect(next.map((row) => row[0])).toEqual(['A', '1'])
  })

  it('книга structure.xlsx отдаёт структурные проблемы с листа', async () => {
    const sheets = await readSheets(await structureBook(), ['Отчёт за март'])
    const info = sheets[0]!.info
    expect(info.structure.length).toBeGreaterThan(0)
    const kinds = new Set(info.structure.map((issue) => issue.kind))
    expect(kinds.has('total_rows') || kinds.has('multi_table') || kinds.has('empty_headers')).toBe(true)
    expect(info.structureMeta.merges?.length ?? 0).toBeGreaterThan(0)
  })
})

describe('inspectWorkbook · structure preview', () => {
  it('на осмотре без полной решётки тоже видит структуру', async () => {
    const { inspectWorkbook } = await import('./xlsx')
    const bytes = new Uint8Array(await readFile(new URL('../fixtures/structure.xlsx', import.meta.url)))
    const sheets = await inspectWorkbook(bytes)
    const info = sheets.find((sheet) => sheet.name === 'Отчёт за март')
    expect(info).toBeTruthy()
    expect(info!.structure.length).toBeGreaterThan(0)
    expect(info!.structureMeta.merges?.length ?? 0).toBeGreaterThan(0)
  })
})
