import { describe, expect, it } from 'vitest'
import { hoursBeforePhrase } from '@tableapp/schema'
import {
  insertNotificationToken,
  parseNotificationTemplate,
  renderNotificationTemplate,
} from './template'

describe('notification template', () => {
  it('разбирает чипы полей', () => {
    const parts = parseNotificationTemplate('Оплата {{amount}} за {{title}}')
    expect(parts).toEqual([
      { type: 'text', text: 'Оплата ' },
      { type: 'token', key: 'amount', label: 'Сумма' },
      { type: 'text', text: ' за ' },
      { type: 'token', key: 'title', label: 'Название' },
    ])
  })

  it('рендерит сумму и дату в русском формате', () => {
    const text = renderNotificationTemplate(
      'Оплата получена: {{amount}} за {{title}} {{when}}',
      {
        title: 'Стрижка',
        amountKopecks: 150_000,
        when: '2026-03-16T15:00:00',
      },
    )
    expect(text.replace(/\u00a0/g, ' ')).toBe('Оплата получена: 1 500 ₽ за Стрижка 16.03.2026, 15:00')
  })

  it('не дублирует токен при вставке', () => {
    expect(insertNotificationToken('Привет {{title}}', 'title')).toBe('Привет {{title}}')
    expect(insertNotificationToken('Привет ', 'client')).toBe('Привет {{client}}')
  })
})

describe('hoursBeforePhrase', () => {
  it('полные плюралы часов', () => {
    expect(hoursBeforePhrase(1)).toBe('за 1 час')
    expect(hoursBeforePhrase(2)).toBe('за 2 часа')
    expect(hoursBeforePhrase(5)).toBe('за 5 часов')
    expect(hoursBeforePhrase(21)).toBe('за 21 час')
    expect(hoursBeforePhrase(22)).toBe('за 22 часа')
    expect(hoursBeforePhrase(25)).toBe('за 25 часов')
  })
})
