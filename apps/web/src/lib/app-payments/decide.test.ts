import { describe, expect, it } from 'vitest'
import { decideAppPayment } from './decide'

const base = {
  status: 'pending' as const,
  amount: 150_000,
  currency: 'RUB',
  providerAt: null as Date | null,
}

describe('decideAppPayment', () => {
  it('подтверждает успешную оплату', () => {
    expect(decideAppPayment(base, {
      providerId: 'p1',
      status: 'succeeded',
      refunded: 0,
      confirmationUrl: null,
      amount: 150_000,
      currency: 'RUB',
      at: new Date('2026-01-02T00:00:00Z'),
    })).toEqual({ action: 'succeed', at: new Date('2026-01-02T00:00:00Z') })
  })

  it('не откатывает succeeded в canceled', () => {
    expect(decideAppPayment({
      ...base,
      status: 'succeeded',
      providerAt: new Date('2026-01-02T00:00:00Z'),
    }, {
      providerId: 'p1',
      status: 'canceled',
      refunded: 0,
      confirmationUrl: null,
      amount: 150_000,
      currency: 'RUB',
      at: new Date('2026-01-03T00:00:00Z'),
    })).toEqual({ action: 'none' })
  })

  it('отказывает при чужой сумме', () => {
    expect(decideAppPayment(base, {
      providerId: 'p1',
      status: 'succeeded',
      refunded: 0,
      confirmationUrl: null,
      amount: 100,
      currency: 'RUB',
      at: new Date(),
    })).toMatchObject({ action: 'refuse' })
  })
})
