import { describe, expect, it } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { hasCrmCardFields, recordCardFields } from './record-list-card'

const field = (partial: {
  id: string
  name: string
  type: Field['type']
  options?: unknown
}): Field => ({
  tableId: 't',
  description: null,
  position: 'a1',
  ...partial,
  options: normalizeFieldOptions(partial.type, (partial.options ?? {}) as never),
}) as Field

describe('recordCardFields', () => {
  it('picks status, deadline, amount and paid', () => {
    const fields = [
      field({ id: 'n', name: 'Клиент', type: 'text' }),
      field({ id: 's', name: 'Статус', type: 'single_select', options: { choices: [] } }),
      field({ id: 'd', name: 'Срок', type: 'date' }),
      field({ id: 'm', name: 'Сумма', type: 'number', options: { format: 'currency' } }),
      field({ id: 'p', name: 'Оплачено', type: 'checkbox' }),
    ]
    const card = recordCardFields(fields, 'n')
    expect(card.status?.id).toBe('s')
    expect(card.deadline?.id).toBe('d')
    expect(card.amount?.id).toBe('m')
    expect(card.paid?.id).toBe('p')
    expect(hasCrmCardFields(fields, 'n')).toBe(true)
  })
})
