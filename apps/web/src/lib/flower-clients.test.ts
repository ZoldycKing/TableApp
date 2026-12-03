import { describe, expect, it } from 'vitest'
import {
  flowerMemorableDateSummary,
  flowerMemorableInReminderWindow,
  flowerNearestMemorable,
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

  it('labels next occurrence with relative text and age hint, not the birth year as the date', () => {
    const birthday = parseFlowerMemorableDates('[{"id":"a","title":"День рождения","day":5,"month":12,"year":1988,"forWhom":""}]')[0]!
    const wedding = parseFlowerMemorableDates('[{"id":"b","title":"Годовщина свадьбы","day":15,"month":6,"year":2019,"forWhom":""}]')[0]!
    expect(flowerMemorableDateSummary(birthday, '2026-12-03')).toBe('День рождения · 05.12 · через 2 дня · исполнится 38')
    expect(flowerMemorableDateSummary(wedding, '2026-12-03')).toBe('Годовщина свадьбы · 15.06 · через 194 дня · исполнится 8')
    expect(flowerNearestMemorable([wedding, birthday], '2026-12-03')?.title).toBe('День рождения')
  })

  it('builds occasion from checkout toggle', () => {
    const item = flowerOccasionFromCheckout({ title: 'День учителя', date: '2026-12-04' })
    expect(item).toMatchObject({ title: 'День учителя', day: 4, month: 12, year: null })
  })
})
