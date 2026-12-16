import { describe, expect, it } from 'vitest'
import { splitWebhookDisplay } from './app-payment-settings'

describe('splitWebhookDisplay', () => {
  it('оставляет хвост пути целым для middle-ellipsis', () => {
    expect(splitWebhookDisplay('https://app.tableapp.ru/api/app-payments/yookassa')).toEqual({
      start: 'https://app.tableapp.ru/api',
      end: '/app-payments/yookassa',
    })
  })
})
