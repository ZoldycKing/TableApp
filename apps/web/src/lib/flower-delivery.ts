/** Owner-configured flower delivery slots and checkout eligibility. */

export type FlowerDeliverySlot = {
  id: string
  label: string
  /** HH:MM */
  start: string
  /** HH:MM — for express slots, end may equal start */
  end: string
  price: number
  /** null = unlimited */
  maxOrders: number | null
  /** 0=Sun … 6=Sat; empty = every day */
  days: number[]
  enabled: boolean
  /** «в течение N часов» style — no hard end window for display */
  express?: boolean
}

export type FlowerDeliveryConfig = {
  slots: FlowerDeliverySlot[]
  minLeadMinutes: number
  pickupStart: string
  pickupEnd: string
}

export const FLOWER_DELIVERY_DEFAULT: FlowerDeliveryConfig = {
  minLeadMinutes: 120,
  pickupStart: '10:00',
  pickupEnd: '20:00',
  slots: [
    { id: 'slot_am', label: '09:00–11:00', start: '09:00', end: '11:00', price: 0, maxOrders: 8, days: [1, 2, 3, 4, 5, 6], enabled: true },
    { id: 'slot_mid', label: '11:00–14:00', start: '11:00', end: '14:00', price: 0, maxOrders: 10, days: [1, 2, 3, 4, 5, 6, 0], enabled: true },
    { id: 'slot_pm', label: '14:00–18:00', start: '14:00', end: '18:00', price: 350, maxOrders: 10, days: [1, 2, 3, 4, 5, 6, 0], enabled: true },
    { id: 'slot_eve', label: '18:00–21:00', start: '18:00', end: '21:00', price: 450, maxOrders: 6, days: [1, 2, 3, 4, 5, 6], enabled: true },
    { id: 'slot_express', label: 'В течение 2 часов', start: '10:00', end: '20:00', price: 700, maxOrders: 4, days: [1, 2, 3, 4, 5, 6], enabled: true, express: true },
  ],
}

export function parseHm(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim())
  if (!match) return null
  const h = Number(match[1])
  const m = Number(match[2])
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) return null
  return h * 60 + m
}

export function formatHm(totalMinutes: number) {
  const mins = ((Math.trunc(totalMinutes) % (24 * 60)) + 24 * 60) % (24 * 60)
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function flowerDeliverySlotLabel(slot: FlowerDeliverySlot) {
  if (slot.express) return slot.label || 'В течение 2 часов'
  if (slot.label.trim()) return slot.label
  return `${slot.start}–${slot.end}`
}

export function normalizeFlowerDelivery(raw: unknown): FlowerDeliveryConfig {
  if (!raw || typeof raw !== 'object') return FLOWER_DELIVERY_DEFAULT
  const value = raw as Partial<FlowerDeliveryConfig>
  const minLead = Number(value.minLeadMinutes)
  const slotsIn = Array.isArray(value.slots) ? value.slots : FLOWER_DELIVERY_DEFAULT.slots
  const slots = slotsIn.flatMap((slot, index) => {
    if (!slot || typeof slot !== 'object') return []
    const id = String(slot.id || `slot_${index}`).slice(0, 40)
    const start = parseHm(slot.start) == null ? '10:00' : String(slot.start)
    const end = parseHm(slot.end) == null ? '12:00' : String(slot.end)
    const price = Number(slot.price)
    const maxRaw = (slot as { maxOrders?: unknown }).maxOrders
    const max = maxRaw == null || maxRaw === '' ? null : Number(maxRaw)
    const days = Array.isArray(slot.days)
      ? slot.days.map(Number).filter(day => Number.isInteger(day) && day >= 0 && day <= 6)
      : []
    return [{
      id,
      label: String(slot.label || `${start}–${end}`).slice(0, 80),
      start,
      end,
      price: Number.isFinite(price) && price >= 0 ? Math.round(price * 100) / 100 : 0,
      maxOrders: max != null && Number.isFinite(max) && max >= 0 ? Math.trunc(max) : null,
      days,
      enabled: slot.enabled !== false,
      express: Boolean(slot.express),
    } satisfies FlowerDeliverySlot]
  }).slice(0, 20)
  return {
    slots: slots.length ? slots : FLOWER_DELIVERY_DEFAULT.slots,
    minLeadMinutes: Number.isFinite(minLead) && minLead >= 0 ? Math.min(10_080, Math.trunc(minLead)) : 120,
    pickupStart: parseHm(String(value.pickupStart || '')) != null ? String(value.pickupStart) : '10:00',
    pickupEnd: parseHm(String(value.pickupEnd || '')) != null ? String(value.pickupEnd) : '20:00',
  }
}

export type FlowerDeliverySlotState = {
  slot: FlowerDeliverySlot
  disabled: boolean
  reason: string
}

function weekdayOf(day: string) {
  const parts = day.split('-').map(Number)
  if (parts.length !== 3) return null
  const date = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]!, 12, 0, 0))
  if (!Number.isFinite(date.getTime())) return null
  return date.getUTCDay()
}

function minutesNowOnDay(day: string, now: Date, today: string) {
  if (day !== today) return null
  return now.getHours() * 60 + now.getMinutes()
}

/** Eligible slots for a civil day; past / too-soon / full / wrong weekday are disabled with reason. */
export function flowerDeliverySlotsForDay(
  config: FlowerDeliveryConfig,
  day: string,
  options?: { now?: Date; today?: string; ordersBySlot?: Record<string, number> },
): FlowerDeliverySlotState[] {
  const now = options?.now ?? new Date()
  const today = options?.today ?? `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const weekday = weekdayOf(day)
  const nowMins = minutesNowOnDay(day, now, today)
  return config.slots.filter(slot => slot.enabled).map(slot => {
    if (weekday != null && slot.days.length && !slot.days.includes(weekday)) {
      return { slot, disabled: true, reason: 'В этот день интервал недоступен' }
    }
    if (day < today) return { slot, disabled: true, reason: 'Дата уже прошла' }
    const startMins = parseHm(slot.start)
    const endMins = parseHm(slot.end)
    if (startMins == null || endMins == null) return { slot, disabled: true, reason: 'Интервал настроен неверно' }
    if (day === today && nowMins != null) {
      if (!slot.express && endMins <= nowMins) {
        return { slot, disabled: true, reason: 'Интервал уже закончился' }
      }
      const leadDeadline = startMins - config.minLeadMinutes
      if (nowMins > leadDeadline || (slot.express && nowMins > endMins - config.minLeadMinutes)) {
        return { slot, disabled: true, reason: `Нужно заказать минимум за ${Math.max(1, Math.round(config.minLeadMinutes / 60))} ч` }
      }
    }
    if (slot.maxOrders != null) {
      const used = options?.ordersBySlot?.[slot.id] ?? options?.ordersBySlot?.[slot.label] ?? 0
      if (used >= slot.maxOrders) return { slot, disabled: true, reason: 'На этот интервал уже нет мест' }
    }
    return { slot, disabled: false, reason: '' }
  })
}

export function flowerDeliverySlotByLabel(config: FlowerDeliveryConfig, label: string) {
  const needle = label.trim()
  return config.slots.find(slot => flowerDeliverySlotLabel(slot) === needle || slot.id === needle || slot.label === needle)
}

/** Short customer-facing reason for an unavailable slot (tooltip). */
export function flowerSlotShortReason(reason: string) {
  const text = reason.trim()
  if (!text) return 'Недоступно'
  if (/закончил|прошл/i.test(text)) return 'Уже прошло'
  if (/заказать минимум/i.test(text)) return 'Слишком поздно для заказа'
  if (/нет мест/i.test(text)) return 'Нет мест'
  if (/в этот день/i.test(text)) return 'В этот день не работает'
  return 'Недоступно'
}

/** Owner-side validation before saving delivery settings. Returns a Russian message or null. */
export function flowerDeliveryError(config: FlowerDeliveryConfig): string | null {
  if (!config.slots.length) return 'Добавьте хотя бы один интервал'
  const pickupStart = parseHm(config.pickupStart)
  const pickupEnd = parseHm(config.pickupEnd)
  if (pickupStart == null || pickupEnd == null || pickupEnd <= pickupStart) return 'Самовывоз: время «До» должно быть позже «С»'
  const ids = new Set<string>()
  for (const [index, slot] of config.slots.entries()) {
    const name = flowerDeliverySlotLabel(slot) || `Интервал ${index + 1}`
    if (ids.has(slot.id)) return `«${name}»: повторяющийся интервал`
    ids.add(slot.id)
    const start = parseHm(slot.start)
    const end = parseHm(slot.end)
    if (start == null || end == null) return `«${name}»: укажите время`
    if (!slot.express && end <= start) return `«${name}»: время «До» должно быть позже «С»`
    if (!slot.label.trim()) return `«${name}»: укажите название`
  }
  if (!config.slots.some(slot => slot.enabled)) return 'Включите хотя бы один интервал'
  return null
}
