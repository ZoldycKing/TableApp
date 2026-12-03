import { describe, expect, it } from 'vitest'
import { FLOWER_DELIVERY_DEFAULT, flowerDeliveryError, flowerDeliverySlotsForDay, flowerSlotShortReason } from './flower-delivery'

describe('flower delivery slot reasons', () => {
  it('maps time-based unavailable reasons and never closes on capacity', () => {
    const now = new Date('2026-12-03T15:00:00')
    const states = flowerDeliverySlotsForDay(FLOWER_DELIVERY_DEFAULT, '2026-12-03', {
      now,
      today: '2026-12-03',
      ordersBySlot: { slot_eve: 999 },
    })
    const byId = new Map(states.map(state => [state.slot.id, state]))
    expect(flowerSlotShortReason(byId.get('slot_am')!.reason)).toBe('Уже недоступен')
    expect(flowerSlotShortReason(byId.get('slot_pm')!.reason)).toBe('Уже недоступен')
    expect(byId.get('slot_eve')!.disabled).toBe(false)
    expect(byId.get('slot_eve')!.reason).toBe('')
    expect(FLOWER_DELIVERY_DEFAULT.slots.every(slot => slot.maxOrders == null)).toBe(true)
    expect(flowerSlotShortReason('На этот интервал уже нет мест')).toBe('Мест нет')
    expect(flowerSlotShortReason('')).toBe('Уже недоступен')
  })

  it('validates owner input', () => {
    expect(flowerDeliveryError(FLOWER_DELIVERY_DEFAULT)).toBeNull()
    const [first, ...rest] = FLOWER_DELIVERY_DEFAULT.slots
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, slots: [{ ...first!, start: '12:00', end: '10:00' }, ...rest] })).toContain('«До» должно быть позже «С»')
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, slots: [] })).toBe('Добавьте хотя бы один интервал')
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, pickupStart: '20:00', pickupEnd: '10:00' })).toContain('Самовывоз')
  })
})
