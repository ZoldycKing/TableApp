import { describe, expect, it } from 'vitest'
import {
  buildFlowerReportPayload,
  previousRange,
  rangeForPeriod,
  mapWriteoffReasonForReport,
  classifySaleChannel,
} from './flower-reports-shared'

describe('flower-reports-shared', () => {
  it('builds period ranges from the demo anchor', () => {
    expect(rangeForPeriod('today', undefined, '2026-12-03')).toEqual({ from: '2026-12-03', to: '2026-12-03' })
    expect(rangeForPeriod('7d', undefined, '2026-12-03')).toEqual({ from: '2026-11-27', to: '2026-12-03' })
    expect(rangeForPeriod('30d', undefined, '2026-12-03')).toEqual({ from: '2026-11-04', to: '2026-12-03' })
    expect(previousRange({ from: '2026-11-04', to: '2026-12-03' })).toEqual({ from: '2026-10-05', to: '2026-11-03' })
  })

  it('maps writeoff reasons and sale channels', () => {
    expect(mapWriteoffReasonForReport('Увял')).toBe('Увядание')
    expect(mapWriteoffReasonForReport('Витрина')).toBe('Сборка')
    expect(mapWriteoffReasonForReport('Сборка')).toBe('Сборка')
    expect(classifySaleChannel('Микс витрины')).toBe('Витрина')
    expect(classifySaleChannel('Классика 7 роз')).toBe('Зал')
  })

  it('aggregates KPIs, channels and CSV', () => {
    const payload = buildFlowerReportPayload({
      range: { from: '2026-12-01', to: '2026-12-03' },
      sales: [
        { name: 'Классика 7 роз', date: '2026-12-03', price: 1350, cost: 673, margin: 677, seller: 'Анна' },
        { name: 'Микс витрины', date: '2026-12-02', price: 1100, cost: 548, margin: 552, seller: 'Ольга' },
      ],
      orders: [
        {
          date: '2026-12-03',
          total: 1020,
          cost: 507,
          status: 'done',
          fulfillment: 'pickup',
          paid: true,
          cart: [{ name: 'Нежные тюльпаны', qty: 1, price: 1020, cost: 507 }],
          florist: 'Ольга',
        },
        {
          date: '2026-12-01',
          total: 1700,
          cost: 673,
          status: 'done',
          fulfillment: 'delivery',
          paid: true,
          cart: [{ name: 'Классика 7 роз', qty: 1, price: 1350, cost: 673 }],
          florist: 'Анна',
        },
      ],
      writeoffs: [
        { date: '2026-12-02', reason: 'Увял', cost: 200, author: 'Анна' },
        { date: '2026-12-01', reason: 'Сборка', cost: 100, author: 'Ольга' },
      ],
    })
    expect(payload.empty).toBe(false)
    expect(payload.kpis.find(item => item.key === 'revenue')?.value).toBe(1350 + 1100 + 1020 + 1700)
    expect(payload.channels.find(item => item.channel === 'Зал')?.revenue).toBe(1350)
    expect(payload.channels.find(item => item.channel === 'Витрина')?.revenue).toBe(1100)
    expect(payload.channels.find(item => item.channel === 'Самовывоз')?.revenue).toBe(1020)
    expect(payload.channels.find(item => item.channel === 'Доставка')?.revenue).toBe(1700)
    expect(payload.writeoffs.find(item => item.reason === 'Увядание')?.amount).toBe(200)
    expect(payload.writeoffs.find(item => item.reason === 'Сборка')?.amount).toBe(100)
    expect(payload.florists.some(item => item.name === 'Анна')).toBe(true)
    expect(payload.csv).toContain('Выручка')
    expect(payload.csv).toContain('Топ букетов')
  })
})
