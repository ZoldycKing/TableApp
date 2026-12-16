import { describe, expect, it } from 'vitest'
import { chargeKopecks } from './charge'

describe('chargeKopecks', () => {
  it('полная оплата', () => {
    expect(chargeKopecks({ amountKopecks: 150_000, mode: 'full' })).toEqual({ ok: true, charge: 150_000 })
  })

  it('предоплата процентом', () => {
    expect(chargeKopecks({ amountKopecks: 10_000, mode: 'prepay_percent', prepayPercent: 30 }))
      .toEqual({ ok: true, charge: 3_000 })
  })

  it('предоплата фиксированной суммой', () => {
    expect(chargeKopecks({ amountKopecks: 10_000, mode: 'prepay_fixed', prepayFixedKopecks: 2_500 }))
      .toEqual({ ok: true, charge: 2_500 })
  })

  it('отклоняет предоплату ≥ полной суммы', () => {
    expect(chargeKopecks({ amountKopecks: 1000, mode: 'prepay_fixed', prepayFixedKopecks: 1000 }).ok).toBe(false)
  })
})
