import { describe, expect, it } from 'vitest'
import { FLOWER_DELIVERY_DEFAULT } from './flower-delivery'
import {
  flowerDayBouquetActive,
  flowerDayBouquetBaseFromLines,
  flowerDayBouquetPrice,
  flowerNewPhotoToken,
  flowerPhotoClientScheduleLine,
  flowerPhotoStatusLabel,
  flowerPricePresetMatch,
  flowerStorefrontDeadlineLine,
  parseFlowerOccasionIds,
  parseFlowerPhotoStatus,
  serializeFlowerOccasionIds,
} from './flower-extras-shared'

describe('flower extras shared', () => {
  it('parses photo status labels and ids', () => {
    expect(parseFlowerPhotoStatus('Фото отправлено')).toBe('sent')
    expect(parseFlowerPhotoStatus('Клиент подтвердил')).toBe('confirmed')
    expect(parseFlowerPhotoStatus('Клиент одобрил')).toBe('confirmed')
    expect(parseFlowerPhotoStatus('Просит изменить')).toBe('change')
    expect(flowerPhotoStatusLabel('confirmed')).toBe('Клиент одобрил')
    expect(flowerPhotoStatusLabel('change')).toBe('Просит изменить')
  })

  it('creates an unguessable photo token', () => {
    const token = flowerNewPhotoToken()
    expect(token.length).toBeGreaterThanOrEqual(32)
    expect(token).toMatch(/^[0-9a-f]+$/)
  })

  it('builds client photo schedule lines', () => {
    expect(flowerPhotoClientScheduleLine({
      date: '2026-12-03',
      slot: '14:00–18:00',
      pickup: false,
    })).toBe('Доставим 03.12.2026, 14:00–18:00')
    expect(flowerPhotoClientScheduleLine({
      date: '2026-12-03',
      slot: '14:00–18:00',
      pickup: true,
    })).toBe('Ждём вас 03.12.2026, 14:00–18:00')
  })

  it('computes bouquet-of-the-day price and expiry', () => {
    expect(flowerDayBouquetPrice(1000, 20)).toBe(800)
    expect(flowerDayBouquetActive('2026-12-03', '2026-12-03')).toBe(true)
    expect(flowerDayBouquetActive('2026-12-02', '2026-12-03')).toBe(false)
    expect(flowerDayBouquetBaseFromLines([
      { qty: 2, cost: 100, retail: 250 },
      { qty: 1, cost: 40, retail: 0 },
    ], 100)).toBe(580)
  })

  it('matches price presets', () => {
    expect(flowerPricePresetMatch(1999, 'lt2')).toBe(true)
    expect(flowerPricePresetMatch(2000, 'lt2')).toBe(false)
    expect(flowerPricePresetMatch(2500, '2to4')).toBe(true)
    expect(flowerPricePresetMatch(4000, 'gt4')).toBe(true)
  })

  it('serializes occasions', () => {
    expect(parseFlowerOccasionIds('["mom","date"]')).toEqual(['mom', 'date'])
    expect(serializeFlowerOccasionIds(['birthday', 'mom', 'mom'])).toBe('["birthday","mom"]')
  })

  it('builds storefront deadline from slots and lead time', () => {
    const now = new Date('2026-12-03T07:00:00.000Z')
    const line = flowerStorefrontDeadlineLine(FLOWER_DELIVERY_DEFAULT, {
      now,
      today: '2026-12-03',
    })
    // Default lead 120 min; first open non-express slot after lead.
    expect(line).toMatch(/^Доставим сегодня к \d{2}:\d{2}, если закажете до \d{2}:\d{2}$/)

    const late = flowerStorefrontDeadlineLine(
      {
        ...FLOWER_DELIVERY_DEFAULT,
        slots: FLOWER_DELIVERY_DEFAULT.slots.map(slot => ({ ...slot, enabled: false })),
      },
      { now: new Date('2026-12-03T22:00:00.000Z'), today: '2026-12-03' },
    )
    expect(late.startsWith('Доставим завтра с ')).toBe(true)
  })
})
