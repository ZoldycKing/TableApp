import { describe, expect, it } from 'vitest'
import {
  formatKopecks,
  parseRublesValue,
  renderPayDescription,
  resolveAmountKopecks,
  resolveCharge,
  rublesToKopecks,
} from './amount'

describe('app payment amount', () => {
  it('переводит рубли в копейки с округлением', () => {
    expect(rublesToKopecks(1500)).toBe(150_000)
    expect(rublesToKopecks(10.005)).toBe(1001)
    expect(rublesToKopecks(10.004)).toBe(1000)
  })

  it('форматирует «1 500 ₽»', () => {
    expect(formatKopecks(150_000).replace(/\u00a0/g, ' ')).toBe('1 500 ₽')
    expect(formatKopecks(150_050).replace(/\u00a0/g, ' ')).toBe('1 500,50 ₽')
  })

  it('полная / процент / фикс ₽', () => {
    expect(resolveCharge({ amountKopecks: 150_000, mode: 'full' }))
      .toEqual({ ok: true, amountKopecks: 150_000, chargeKopecks: 150_000 })
    expect(resolveCharge({ amountKopecks: 10_000, mode: 'prepay_percent', prepayPercent: 30 }))
      .toEqual({ ok: true, amountKopecks: 10_000, chargeKopecks: 3_000 })
    expect(resolveCharge({ amountKopecks: 10_000, mode: 'prepay_fixed', prepayFixedRubles: 25 }))
      .toEqual({ ok: true, amountKopecks: 10_000, chargeKopecks: 2_500 })
  })

  it('сумма 0 или пустое поле → понятная ошибка', () => {
    expect(resolveAmountKopecks({ kind: 'field', fieldValue: null }).ok).toBe(false)
    expect(resolveAmountKopecks({ kind: 'field', fieldValue: '' }).ok).toBe(false)
    expect(resolveAmountKopecks({ kind: 'field', fieldValue: 0 }).ok).toBe(false)
    expect(resolveAmountKopecks({ kind: 'fixed', fixedRubles: 0 }).ok).toBe(false)
    expect(resolveAmountKopecks({ kind: 'field', fieldValue: 12.5 }))
      .toEqual({ ok: true, amountKopecks: 1_250 })
  })

  it('читает сумму из строки с пробелами и запятой', () => {
    expect(parseRublesValue('1 500,50')).toBe(1500.5)
  })

  it('подставляет название в описание', () => {
    expect(renderPayDescription('Оплата «{{title}}»', 'Стрижка')).toBe('Оплата «Стрижка»')
  })
})
