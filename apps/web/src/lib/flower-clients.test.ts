import { describe, expect, it } from 'vitest'
import {
  flowerMemorableInReminderWindow,
  flowerNormalizePhone,
  flowerOccasionFromCheckout,
  flowerNextMemorableOccurrence,
  parseFlowerMemorableDates,
} from './flower-clients-shared'

describe('flower clients helpers', () => {
  it('dedupes phones by last 10 digits', () => {
    expect(flowerNormalizePhone('+7 900 111-22-33')).toBe('9001112233')
    expect(flowerNormalizePhone('8 (900) 111-22-33')).toBe('9001112233')
    expect(flowerNormalizePhone('9001112233')).toBe('9001112233')
  })

  it('detects memorable dates inside the 3-day reminder window', () => {
    const mama = parseFlowerMemorableDates('[{"id":"a","title":"День рождения мамы","day":6,"month":12,"year":null,"forWhom":"мама"}]')[0]!
    const far = parseFlowerMemorableDates('[{"id":"b","title":"Новый год","day":31,"month":12,"year":null,"forWhom":""}]')[0]!
    expect(flowerMemorableInReminderWindow(mama, '2026-12-03')).toBe(true)
    expect(flowerMemorableInReminderWindow(far, '2026-12-03')).toBe(false)
    expect(flowerNextMemorableOccurrence(mama, '2026-12-03')).toBe('2026-12-06')
  })

  it('builds occasion from checkout toggle', () => {
    const item = flowerOccasionFromCheckout({ title: 'День учителя', date: '2026-12-04' })
    expect(item).toMatchObject({ title: 'День учителя', day: 4, month: 12, year: null })
  })
})
