import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from './fields'
import {
  CURRENT_USER_FILTER,
  assigneeField,
  desiredSystemKeys,
  draftDefaultsFromView,
  paidCheckboxField,
  planSystemViewInserts,
  systemViewConfig,
} from './system-views'
import { defaultViewConfig, type View } from './views'

const field = (partial: Partial<Field> & Pick<Field, 'id' | 'name' | 'type'>): Field =>
  ({
    tableId: 't',
    description: null,
    position: 'a1',
    options: normalizeFieldOptions(partial.type, {}),
    ...partial,
  }) as unknown as Field

describe('system views', () => {
  const email = field({ id: 'f_email', name: 'Ответственный', type: 'email' })
  const paid = field({ id: 'f_paid', name: 'Оплачено', type: 'checkbox' })
  const amount = {
    ...field({ id: 'f_sum', name: 'Сумма', type: 'number' }),
    options: normalizeFieldOptions('number', {
      format: 'currency',
      currency: 'RUB',
      precision: 2,
    }),
  } as unknown as Field

  it('detects assignee and paid fields', () => {
    expect(assigneeField([email, paid])?.id).toBe('f_email')
    expect(paidCheckboxField([email, paid])?.id).toBe('f_paid')
    expect(desiredSystemKeys([email, paid, amount])).toEqual(['all', 'mine', 'unpaid'])
  })

  it('builds mine/unpaid filters with current-user sentinel', () => {
    const mine = systemViewConfig('mine', [email, paid])
    expect(mine.filter.conditions).toHaveLength(1)
    const condition = mine.filter.conditions[0]!
    expect('fieldId' in condition).toBe(true)
    if ('fieldId' in condition) {
      expect(condition.fieldId).toBe('f_email')
      expect(condition.value).toBe(CURRENT_USER_FILTER)
    }

    const unpaid = systemViewConfig('unpaid', [email, paid])
    const unpaidCond = unpaid.filter.conditions[0]!
    expect('fieldId' in unpaidCond).toBe(true)
    if ('fieldId' in unpaidCond) expect(unpaidCond.value).toBe(false)
  })

  it('fills draft defaults from mine/unpaid filters', () => {
    const mine = systemViewConfig('mine', [email, paid])
    const data = draftDefaultsFromView([email, paid], mine, { id: 'u1', email: 'demo@tableapp.ru' })
    expect(data.f_email).toBe('demo@tableapp.ru')
    expect(data.f_paid).toBe(false)

    const unpaid = systemViewConfig('unpaid', [email, paid])
    const unpaidData = draftDefaultsFromView([email, paid], unpaid, { id: 'u1', email: 'demo@tableapp.ru' })
    expect(unpaidData.f_paid).toBe(false)
  })

  it('plans inserts without duplicating existing system keys', () => {
    const existing = [{
      id: 'v1',
      tableId: 't',
      name: 'Все заявки',
      type: 'grid' as const,
      position: 'a1',
      systemKey: 'all' as const,
      config: defaultViewConfig('grid', 'flt'),
    }] as unknown as View[]
    const plan = planSystemViewInserts('t', [email, paid], existing)
    expect(plan.map(item => item.systemKey)).toEqual(['mine', 'unpaid'])
  })
})
