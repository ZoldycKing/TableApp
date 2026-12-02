import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from './fields'
import {
  CURRENT_USER_FILTER,
  assigneeField,
  draftDefaultsFromView,
  paidCheckboxField,
} from './system-views'
import { defaultViewConfig } from './views'

const field = (partial: Partial<Field> & Pick<Field, 'id' | 'name' | 'type'>): Field =>
  ({
    tableId: 't',
    description: null,
    position: 'a1',
    options: normalizeFieldOptions(partial.type, {}),
    ...partial,
  }) as unknown as Field

describe('view filter helpers', () => {
  const email = field({ id: 'f_email', name: 'Ответственный', type: 'email' })
  const paid = field({ id: 'f_paid', name: 'Оплачено', type: 'checkbox' })

  it('detects assignee and paid fields', () => {
    expect(assigneeField([email, paid])?.id).toBe('f_email')
    expect(paidCheckboxField([email, paid])?.id).toBe('f_paid')
  })

  it('fills draft defaults from mine/unpaid-style filters', () => {
    const mine = defaultViewConfig('grid', 'flt')
    mine.filter.conditions = [{ id: 'c1', fieldId: 'f_email', op: 'is', value: CURRENT_USER_FILTER }]
    const data = draftDefaultsFromView([email, paid], mine, { id: 'u1', email: 'demo@tableapp.ru' })
    expect(data.f_email).toBe('demo@tableapp.ru')
    expect(data.f_paid).toBe(false)

    const unpaid = defaultViewConfig('grid', 'flt2')
    unpaid.filter.conditions = [{ id: 'c2', fieldId: 'f_paid', op: 'is', value: false }]
    const unpaidData = draftDefaultsFromView([email, paid], unpaid, { id: 'u1', email: 'demo@tableapp.ru' })
    expect(unpaidData.f_paid).toBe(false)
  })
})
