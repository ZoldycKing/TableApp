import { describe, expect, it } from 'vitest'
import {
  formatCountdown,
  parseSlotStart,
  slotStartMs,
  flowerTodayNow,
} from './flower-today-shared'
import { parseFlowerStockTake } from './flower-order-assemble'

describe('flower today countdown', () => {
  const clock = flowerTodayNow()
  const now = clock.getTime()
  const day = `${clock.getFullYear()}-${String(clock.getMonth() + 1).padStart(2, '0')}-${String(clock.getDate()).padStart(2, '0')}`

  it('parses slot starts and formats overdue / upcoming', () => {
    expect(parseSlotStart('09:00–11:00')).toBe(9 * 60)
    expect(parseSlotStart('11:00–14:00')).toBe(11 * 60)
    const overdueStart = slotStartMs(day, '09:00–11:00', now)!
    const soonStart = slotStartMs(day, '11:00–14:00', now)!
    expect(formatCountdown(overdueStart, now)).toMatchObject({ overdue: true })
    expect(formatCountdown(overdueStart, now).text).toMatch(/^просрочен на /)
    expect(formatCountdown(soonStart, now)).toMatchObject({ overdue: false })
    expect(formatCountdown(soonStart, now).text).toMatch(/^через /)
  })
})

describe('parseFlowerStockTake', () => {
  it('parses take payload and rejects junk', () => {
    expect(parseFlowerStockTake('')).toBeNull()
    expect(parseFlowerStockTake('{')).toBeNull()
    const raw = JSON.stringify({
      lines: [{ itemId: 'i1', name: 'Роза', qty: 2, batches: [{ batchId: 'b1', qty: 2 }] }],
      shortfall: true,
      at: '2026-12-03T10:40:00.000Z',
    })
    const parsed = parseFlowerStockTake(raw)
    expect(parsed?.shortfall).toBe(true)
    expect(parsed?.lines).toEqual([{ itemId: 'i1', name: 'Роза', qty: 2, batches: [{ batchId: 'b1', qty: 2 }] }])
  })
})
