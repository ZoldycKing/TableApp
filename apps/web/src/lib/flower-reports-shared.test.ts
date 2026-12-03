import { describe, expect, it } from 'vitest'
import {
  buildFlowerReportPayload,
  previousRange,
  rangeForPeriod,
  mapWriteoffReasonForReport,
  classifySaleChannel,
  formatCompactRubles,
  flowerReportCalendarDay,
  flowerReportHour,
  FLOWER_REPORT_HOUR_START,
  FLOWER_REPORT_HOUR_END,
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

  it('formats compact ruble axis labels', () => {
    expect(formatCompactRubles(0)).toBe('0')
    expect(formatCompactRubles(10_000)).toBe('10 тыс.')
    expect(formatCompactRubles(3500)).toBe('3.5 тыс.')
  })

  it('maps zoned ISO timestamps to the Moscow calendar day and hour', () => {
    expect(flowerReportCalendarDay('2026-12-03')).toBe('2026-12-03')
    expect(flowerReportCalendarDay('2026-12-02T21:00:00.000Z')).toBe('2026-12-03')
    expect(flowerReportCalendarDay('2026-12-03T12:40:00.000Z')).toBe('2026-12-03')
    expect(flowerReportCalendarDay('2026-12-03T15:40:00')).toBe('2026-12-03')
    expect(flowerReportCalendarDay('03.12.2026')).toBe('2026-12-03')
    expect(flowerReportHour('2026-12-03T12:40:00.000Z')).toBe(15)
    expect(flowerReportHour('2026-12-03T07:20:00.000Z')).toBe(10)
    expect(flowerReportHour('2026-12-03T15:40:00')).toBe(15)
    // Date-only → Moscow midnight must not fake an hour bucket.
    expect(flowerReportHour('2026-12-02T21:00:00.000Z')).toBeNull()
    expect(flowerReportHour('2026-12-03')).toBeNull()
  })

  it('aggregates KPIs with percent deltas and CSV', () => {
    const payload = buildFlowerReportPayload({
      range: { from: '2026-12-01', to: '2026-12-03' },
      sales: [
        { name: 'Классика 7 роз', date: '2026-12-03', price: 1350, cost: 673, margin: 677, seller: 'Катя' },
        { name: 'Микс витрины', date: '2026-12-02', price: 1100, cost: 548, margin: 552, seller: 'Марина' },
        // Prior window (same span ending 2026-11-30)
        { name: 'Классика 7 роз', date: '2026-11-30', price: 1200, cost: 600, margin: 600, seller: 'Катя' },
        { name: 'Микс витрины', date: '2026-11-29', price: 1000, cost: 500, margin: 500, seller: 'Марина' },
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
          florist: 'Марина',
        },
        {
          date: '2026-12-01',
          total: 1700,
          cost: 673,
          status: 'done',
          fulfillment: 'delivery',
          paid: true,
          cart: [{ name: 'Классика 7 роз', qty: 1, price: 1350, cost: 673 }],
          florist: 'Катя',
        },
        {
          date: '2026-11-28',
          total: 1500,
          cost: 700,
          status: 'done',
          fulfillment: 'delivery',
          paid: true,
          cart: [{ name: 'Классика 7 роз', qty: 1, price: 1500, cost: 700 }],
          florist: 'Катя',
        },
      ],
      writeoffs: [
        { date: '2026-12-02', reason: 'Увял', cost: 200, author: 'Катя' },
        { date: '2026-12-01', reason: 'Сборка', cost: 100, author: 'Марина' },
        { date: '2026-11-29', reason: 'Увял', cost: 250, author: 'Катя' },
      ],
    })
    expect(payload.empty).toBe(false)
    expect(payload.kpis.find(item => item.key === 'revenue')?.value).toBe(1350 + 1100 + 1020 + 1700)
    const revenueDelta = payload.kpis.find(item => item.key === 'revenue')
    expect(revenueDelta?.deltaLabel?.includes('%')).toBe(true)
    expect(revenueDelta?.deltaCaption).toBe('к прошлому периоду')
    const writeoffs = payload.kpis.find(item => item.key === 'writeoffs')
    // Current 300 vs prior 250 → rising write-offs stay red (tone down after invert)
    expect(writeoffs?.deltaTone).toBe('down')
    expect(payload.channels.find(item => item.channel === 'Зал')?.revenue).toBe(1350)
    expect(payload.channels.find(item => item.channel === 'Витрина')?.revenue).toBe(1100)
    expect(payload.channels.find(item => item.channel === 'Самовывоз')?.revenue).toBe(1020)
    expect(payload.channels.find(item => item.channel === 'Доставка')?.revenue).toBe(1700)
    expect(payload.writeoffs.find(item => item.reason === 'Увядание')?.amount).toBe(200)
    expect(payload.writeoffs.find(item => item.reason === 'Сборка')?.amount).toBe(100)
    expect(payload.writeoffs.find(item => item.reason === 'Увядание')?.share).toBeGreaterThan(0)
    expect(payload.florists.some(item => item.name === 'Катя')).toBe(true)
    expect(payload.florists.some(item => item.name === 'Марина')).toBe(true)
    expect(payload.csv).toContain('Выручка')
    expect(payload.csv).toContain('Топ букетов')
  })

  it('keeps today hourly chart equal to today KPI revenue', () => {
    const payload = buildFlowerReportPayload({
      range: { from: '2026-12-03', to: '2026-12-03' },
      sales: [
        { name: 'Классика 7 роз', date: '2026-12-03', hour: 10, price: 1350, cost: 673, margin: 677, seller: 'Катя' },
        { name: 'Свой букет', date: '2026-12-03', hour: 15, price: 610, cost: 305, margin: 305, seller: 'Марина' },
      ],
      orders: [
        {
          date: '2026-12-03',
          hour: 11,
          total: 856,
          cost: 428,
          status: 'collecting',
          fulfillment: 'pickup',
          paid: true,
          cart: [{ name: 'Букет дня', qty: 1, price: 856, cost: 428 }],
          florist: 'Катя',
        },
        {
          date: '2026-12-03',
          hour: 13,
          total: 1100,
          cost: 548,
          status: 'ready',
          fulfillment: 'pickup',
          paid: true,
          cart: [{ name: 'Микс витрины', qty: 1, price: 1100, cost: 548 }],
          florist: 'Марина',
        },
        {
          date: '2026-12-03',
          hour: 18,
          total: 1020,
          cost: 507,
          status: 'done',
          fulfillment: 'pickup',
          paid: true,
          cart: [{ name: 'Нежные тюльпаны', qty: 1, price: 1020, cost: 507 }],
          florist: 'Марина',
        },
      ],
      writeoffs: [],
    })
    const revenue = payload.kpis.find(item => item.key === 'revenue')?.value
    expect(revenue).toBe(4936)
    expect(payload.kpis.find(item => item.key === 'orders')?.label).toBe('Чеки')
    expect(payload.kpis.find(item => item.key === 'orders')?.value).toBe(5)
    expect(payload.days).toHaveLength(FLOWER_REPORT_HOUR_END - FLOWER_REPORT_HOUR_START + 1)
    expect(payload.days[0]?.label).toBe('08')
    expect(payload.days.at(-1)?.label).toBe('22')
    expect(payload.days.reduce((sum, day) => sum + day.revenue, 0)).toBe(4936)
    expect(payload.days.find(day => day.label === '10')?.revenue).toBe(1350)
    expect(payload.days.find(day => day.label === '18')?.revenue).toBe(1020)
    expect(payload.kpis.find(item => item.key === 'revenue')?.deltaCaption).toBe('к вчера')
  })

  it('shows an em dash when the previous period is empty', () => {
    const payload = buildFlowerReportPayload({
      range: { from: '2026-12-03', to: '2026-12-03' },
      sales: [{ name: 'Классика 7 роз', date: '2026-12-03', price: 1000, cost: 400, margin: 600, seller: 'Катя' }],
      orders: [],
      writeoffs: [],
    })
    for (const kpi of payload.kpis) {
      expect(kpi.deltaLabel).toBe('—')
      expect(kpi.deltaTone).toBe('empty')
    }
  })
})
