import { describe, expect, it } from 'vitest'
import { FLOWER_DELIVERY_DEFAULT, flowerDeliveryError, flowerDeliverySlotsForDay, flowerSlotShortReason } from './flower-delivery'

describe('flower delivery slot reasons', () => {
  it('maps every unavailable reason to a short tooltip', () => {
    const now = new Date('2026-12-03T15:00:00')
    const states = flowerDeliverySlotsForDay(FLOWER_DELIVERY_DEFAULT, '2026-12-03', { now, today: '2026-12-03', ordersBySlot: { slot_eve: 6 } })
    const reasons = new Map(states.map(state => [state.slot.id, flowerSlotShortReason(state.reason)]))
    expect(reasons.get('slot_am')).toBe('Уже прошло')
    expect(reasons.get('slot_pm')).toBe('Слишком поздно для заказа')
    expect(reasons.get('slot_eve')).toBe('Нет мест')
    expect(flowerSlotShortReason('')).toBe('Недоступно')
  })

  it('validates owner input', () => {
    expect(flowerDeliveryError(FLOWER_DELIVERY_DEFAULT)).toBeNull()
    const [first, ...rest] = FLOWER_DELIVERY_DEFAULT.slots
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, slots: [{ ...first!, start: '12:00', end: '10:00' }, ...rest] })).toContain('«До» должно быть позже «С»')
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, slots: [] })).toBe('Добавьте хотя бы один интервал')
    expect(flowerDeliveryError({ ...FLOWER_DELIVERY_DEFAULT, pickupStart: '20:00', pickupEnd: '10:00' })).toContain('Самовывоз')
  })
})
