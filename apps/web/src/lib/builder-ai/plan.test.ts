import { describe, expect, it } from 'vitest'
import { planBuilderAiFallback } from './plan'
import type { BuilderAiAppContext } from './context'

const base: BuilderAiAppContext = {
  appName: 'Тест',
  screenCount: 1,
  screens: [{ id: 'scr_1', name: 'Главная', home: true }],
  tables: [{
    id: 'tbl_1',
    name: 'Клиенты',
    fields: [
      { id: 'fld_1', name: 'Имя', type: 'text' },
      { id: 'fld_2', name: 'Почта', type: 'email' },
    ],
  }],
  isBlank: true,
  templates: [{ id: 'salon', name: 'Салон' }, { id: 'zakazy', name: 'Заказы' }],
}

describe('planBuilderAiFallback', () => {
  it('предлагает поле Телефон', () => {
    const reply = planBuilderAiFallback('добавь поле Телефон в запись', base)
    expect(reply.proposal?.kind).toBe('change')
    if (reply.proposal?.kind === 'change') {
      expect(reply.proposal.operations.some(op => op.op === 'add_field')).toBe(true)
    }
  })

  it('предлагает экран клиентов', () => {
    const reply = planBuilderAiFallback('сделай экран для клиентов с записью', base)
    expect(reply.proposal?.kind).toBe('change')
    if (reply.proposal?.kind === 'change') {
      expect(reply.proposal.operations.some(op => op.op === 'add_collection')).toBe(true)
      expect(reply.proposal.operations.some(op => op.op === 'add_form')).toBe(true)
    }
  })

  it('просит таблицу, если её нет', () => {
    const reply = planBuilderAiFallback('собери приложение для записи', { ...base, tables: [] })
    expect(reply.proposal?.kind).toBe('clarify')
  })
})
