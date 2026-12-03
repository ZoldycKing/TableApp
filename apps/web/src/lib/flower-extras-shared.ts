/** Flower PR7b: photo confirm, bouquet of the day, storefront filters/deadline. */

import { flowerBouquetRoundPrice } from './flower-bouquet-shared'
import { FLOWER_TODAY_DAY } from './flower-today-shared'
import {
  flowerDeliverySlotsForDay,
  formatHm,
  normalizeFlowerDelivery,
  parseHm,
  type FlowerDeliveryConfig,
} from './flower-delivery'

export const FLOWER_OCCASIONS = [
  { id: 'mom', label: 'Маме' },
  { id: 'date', label: 'Свидание' },
  { id: 'sorry', label: 'Извиниться' },
  { id: 'birthday', label: 'День рождения' },
  { id: 'none', label: 'Без повода' },
] as const

export type FlowerOccasionId = (typeof FLOWER_OCCASIONS)[number]['id']

export const FLOWER_PRICE_PRESETS = [
  { id: 'all', label: 'Любая цена', min: 0, max: null as number | null },
  { id: 'lt2', label: 'до 2 000', min: 0, max: 2000 },
  { id: '2to4', label: '2–4 000', min: 2000, max: 4000 },
  { id: 'gt4', label: '4 000+', min: 4000, max: null },
] as const

export type FlowerPhotoStatus = 'none' | 'sent' | 'confirmed' | 'change'

/** Staff-facing photo status labels (never show these on the client photo page). */
export function flowerPhotoStatusLabel(status: FlowerPhotoStatus): string {
  if (status === 'sent') return 'Фото отправлено'
  if (status === 'confirmed') return 'Клиент одобрил'
  if (status === 'change') return 'Просит изменить'
  return ''
}

export function flowerPhotoStatusTone(status: FlowerPhotoStatus): 'neutral' | 'green' | 'amber' | null {
  if (status === 'confirmed') return 'green'
  if (status === 'change') return 'amber'
  if (status === 'sent') return 'neutral'
  return null
}

export function parseFlowerPhotoStatus(raw: unknown): FlowerPhotoStatus {
  const value = String(raw || '').trim()
  if (value === 'sent' || value === 'Фото отправлено') return 'sent'
  if (
    value === 'confirmed'
    || value === 'Клиент одобрил'
    || value === 'Клиент подтвердил'
  ) return 'confirmed'
  if (value === 'change' || value === 'Просит изменить') return 'change'
  return 'none'
}

/** Client-facing schedule line after photo approval (delivery vs pickup). */
export function flowerPhotoClientScheduleLine(input: {
  date: string
  slot: string
  pickup: boolean
}) {
  const dateLabel = (() => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(input.date || '').trim())
    return match ? `${match[3]}.${match[2]}.${match[1]}` : String(input.date || '').trim()
  })()
  const slot = String(input.slot || '').trim()
  const when = [dateLabel, slot].filter(Boolean).join(', ')
  if (!when) return input.pickup ? 'Ждём вас' : 'Отправляем букет'
  return input.pickup ? `Ждём вас ${when}` : `Доставим ${when}`
}

export function flowerPhotoStatusChoiceName(status: Exclude<FlowerPhotoStatus, 'none'>): string {
  return flowerPhotoStatusLabel(status)
}

export function parseFlowerOccasionIds(raw: unknown): FlowerOccasionId[] {
  const allowed = new Set(FLOWER_OCCASIONS.map(item => item.id))
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (Array.isArray(parsed)) {
        return parsed.flatMap(item => {
          const id = String(item || '').trim() as FlowerOccasionId
          return allowed.has(id) ? [id] : []
        })
      }
    } catch { /* ignore */ }
    return raw.split(/[,;]/).flatMap(part => {
      const id = part.trim() as FlowerOccasionId
      return allowed.has(id) ? [id] : []
    })
  }
  if (Array.isArray(raw)) {
    return raw.flatMap(item => {
      const id = String(item || '').trim() as FlowerOccasionId
      return allowed.has(id) ? [id] : []
    })
  }
  return []
}

export function serializeFlowerOccasionIds(ids: readonly FlowerOccasionId[]): string {
  return JSON.stringify([...new Set(ids)])
}

export function flowerNewPhotoToken() {
  const bytes = new Uint8Array(24)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

/** Normalize stored date / ISO midnight to YYYY-MM-DD (flower calendar day). */
export function flowerDayBouquetDay(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const plain = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (plain) return plain[0]
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (iso) {
    let y = Number(iso[1])
    let m = Number(iso[2])
    let d = Number(iso[3])
    const h = Number(iso[4])
    // Local midnight east of UTC often persists as previous day 21:00Z / 22:00Z.
    if (h >= 12) {
      const next = new Date(Date.UTC(y, m - 1, d + 1))
      y = next.getUTCFullYear()
      m = next.getUTCMonth() + 1
      d = next.getUTCDate()
    }
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return raw.slice(0, 10)
}

export function flowerDayBouquetActive(day: string | null | undefined, today = FLOWER_TODAY_DAY) {
  const normalized = flowerDayBouquetDay(day)
  return Boolean(normalized && normalized === today)
}

/** Retail-based day-bouquet list price before discount (sum of unit retail × qty). */
export function flowerDayBouquetBaseFromLines(
  lines: readonly { qty: number; cost: number; retail?: number }[],
  markupPercent = 100,
) {
  const markup = Number.isFinite(markupPercent) ? Math.max(0, markupPercent) : 100
  const sum = lines.reduce((total, line) => {
    const qty = Math.max(0, line.qty)
    const retail = Number.isFinite(line.retail) && (line.retail ?? 0) > 0
      ? Number(line.retail)
      : flowerBouquetRoundPrice(Math.max(0, line.cost) * (1 + markup / 100))
    return total + retail * qty
  }, 0)
  return flowerBouquetRoundPrice(sum)
}

export function flowerDayBouquetPrice(basePrice: number, discountPercent: number) {
  const base = Number.isFinite(basePrice) ? Math.max(0, basePrice) : 0
  const discount = Number.isFinite(discountPercent) ? Math.min(90, Math.max(0, discountPercent)) : 20
  return Math.max(0, Math.round(base * (1 - discount / 100)))
}

/** Hero line from slots + lead time. */
export function flowerStorefrontDeadlineLine(
  delivery: FlowerDeliveryConfig | null | undefined,
  options?: { now?: Date; today?: string },
): string {
  const config = normalizeFlowerDelivery(delivery)
  const now = options?.now ?? new Date()
  const today = options?.today ?? FLOWER_TODAY_DAY
  const states = flowerDeliverySlotsForDay(config, today, { now, today })
  const open = states
    .filter(entry => !entry.disabled && !entry.slot.express)
    .slice()
    .sort((a, b) => (parseHm(a.slot.start) ?? 0) - (parseHm(b.slot.start) ?? 0))
  if (open.length) {
    const next = open[0]!
    const start = parseHm(next.slot.start) ?? 0
    const deadline = Math.max(0, start - config.minLeadMinutes)
    return `Доставим сегодня к ${formatHm(start)}, если закажете до ${formatHm(deadline)}`
  }
  const tomorrow = (() => {
    const [y, m, d] = today.split('-').map(Number)
    const date = new Date(Date.UTC(y!, m! - 1, d! + 1))
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
  })()
  const tomorrowStates = flowerDeliverySlotsForDay(config, tomorrow, { now, today })
  const first = tomorrowStates
    .filter(entry => !entry.disabled && !entry.slot.express)
    .sort((a, b) => (parseHm(a.slot.start) ?? 0) - (parseHm(b.slot.start) ?? 0))[0]
  if (first) return `Доставим завтра с ${formatHm(parseHm(first.slot.start) ?? 9 * 60)}`
  const pickup = parseHm(config.pickupStart) ?? 9 * 60
  return `Доставим завтра с ${formatHm(pickup)}`
}

export function flowerPricePresetMatch(price: number, presetId: string) {
  const preset = FLOWER_PRICE_PRESETS.find(item => item.id === presetId) ?? FLOWER_PRICE_PRESETS[0]!
  if (preset.max == null) return price >= preset.min
  if (preset.id === 'lt2') return price < preset.max
  if (preset.id === '2to4') return price >= preset.min && price < preset.max
  return price >= preset.min
}
