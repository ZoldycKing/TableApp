import { describe, expect, it } from 'vitest'
import type { Field, ViewConfig } from '@tableapp/schema'
import { defaultViewConfig } from '@tableapp/schema'
import {
  densityFromRowHeight,
  mobileCardDetailFields,
  mobileCardTitleField,
  moveFieldInOrder,
  orderedViewFields,
  rowHeightFromDensity,
  setSingleGroupBy,
  toggleHiddenField,
  viewSettingsActive,
} from './view-layout'

function field(id: string, name: string, type: Field['type'], options: unknown = {}, position = id): Field {
  return { id, tableId: 't', name, description: null, position, type, options } as Field
}

const fields: Field[] = [
  field('f1', 'Клиент', 'text'),
  field('f2', 'Статус', 'single_select', { choices: [{ id: 'c1', name: 'Новая', color: 'blue' }] }),
  field('f3', 'Сумма', 'number', { format: 'currency', precision: 2 }),
  field('f4', 'Срок', 'date', { includeTime: false }),
  field('f5', 'Ответственный', 'member', { allowMultiple: false }),
  field('f6', 'Заметка', 'text'),
]

function config(overrides: Partial<ViewConfig> = {}): ViewConfig {
  return { ...defaultViewConfig('grid', 'flt'), ...overrides } as ViewConfig
}

describe('viewSettingsActive', () => {
  it('is false for defaults including mobile cards', () => {
    expect(viewSettingsActive({ hiddenFieldIds: [], groupBy: [] })).toBe(false)
    expect(viewSettingsActive({
      hiddenFieldIds: [],
      groupBy: [],
      showMobileLayout: true,
      mobileLayout: 'cards',
    })).toBe(false)
  })

  it('is true for hidden fields, grouping, density, or mobile table mode', () => {
    expect(viewSettingsActive({ hiddenFieldIds: ['f2'], groupBy: [] })).toBe(true)
    expect(viewSettingsActive({ hiddenFieldIds: [], groupBy: [{ fieldId: 'f2', direction: 'asc' }] })).toBe(true)
    expect(viewSettingsActive({ hiddenFieldIds: [], groupBy: [], rowHeight: 'medium' })).toBe(true)
    expect(viewSettingsActive({
      hiddenFieldIds: [],
      groupBy: [],
      showMobileLayout: true,
      mobileLayout: 'table',
    })).toBe(true)
  })
})

describe('field visibility and order', () => {
  it('toggles visibility', () => {
    expect(toggleHiddenField([], 'f2', false)).toEqual(['f2'])
    expect(toggleHiddenField(['f2'], 'f2', true)).toEqual([])
  })

  it('orders fields and moves by drag index', () => {
    expect(orderedViewFields(fields, ['f3', 'f1']).map(f => f.id)).toEqual([
      'f3', 'f1', 'f2', 'f4', 'f5', 'f6',
    ])
    expect(moveFieldInOrder(fields, ['f1', 'f2', 'f3'], 'f3', 0)).toEqual([
      'f3', 'f1', 'f2', 'f4', 'f5', 'f6',
    ])
  })
})

describe('grouping helper', () => {
  it('sets a single group or clears', () => {
    expect(setSingleGroupBy(fields, 'f2')).toEqual([{ fieldId: 'f2', direction: 'asc' }])
    expect(setSingleGroupBy(fields, '')).toEqual([])
    expect(setSingleGroupBy(fields, 'missing')).toEqual([])
  })
})

describe('mobile card fields', () => {
  it('uses first visible field as title and up to 4 details', () => {
    const cfg = config({ fieldOrder: fields.map(f => f.id) })
    expect(mobileCardTitleField(fields, cfg, 'f1')?.id).toBe('f1')
    expect(mobileCardDetailFields(fields, cfg, 'f1').map(f => f.id)).toEqual(['f2', 'f3', 'f4', 'f5'])
  })

  it('respects hidden fields and order from View → Поля', () => {
    const cfg = config({
      fieldOrder: ['f1', 'f6', 'f2', 'f3', 'f4', 'f5'],
      hiddenFieldIds: ['f6', 'f5'],
    })
    expect(mobileCardTitleField(fields, cfg)?.id).toBe('f1')
    expect(mobileCardDetailFields(fields, cfg, 'f1').map(f => f.id)).toEqual(['f2', 'f3', 'f4'])
  })
})

describe('density', () => {
  it('maps rowHeight ↔ density labels', () => {
    expect(densityFromRowHeight('short')).toBe('compact')
    expect(densityFromRowHeight('medium')).toBe('regular')
    expect(rowHeightFromDensity('compact')).toBe('short')
    expect(rowHeightFromDensity('regular')).toBe('medium')
  })
})
