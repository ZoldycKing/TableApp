import { FLOWER_TODAY_DAY, flowerTodayNow } from './flower-today-shared'

export type FlowerMemorableDate = {
  id: string
  title: string
  day: number
  month: number
  year: number | null
  forWhom: string
}

export type FlowerClientRecipient = {
  id: string
  name: string
  phone: string
  address: string
}

/** Digits-only phone key (last 10 for RU). Empty if too short. */
export function flowerNormalizePhone(raw: string): string {
  const digits = String(raw || '').replace(/\D+/g, '')
  if (digits.length >= 11 && (digits.startsWith('7') || digits.startsWith('8'))) return digits.slice(-10)
  if (digits.length >= 10) return digits.slice(-10)
  return digits.length >= 7 ? digits : ''
}

export function flowerFormatPhoneDisplay(raw: string): string {
  const key = flowerNormalizePhone(raw)
  if (key.length === 10) {
    return `+7 ${key.slice(0, 3)} ${key.slice(3, 6)}-${key.slice(6, 8)}-${key.slice(8)}`
  }
  return String(raw || '').trim() || '—'
}

export function parseFlowerMemorableDates(raw: unknown): FlowerMemorableDate[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item, index) => {
      if (!item || typeof item !== 'object') return []
      const row = item as Record<string, unknown>
      const day = Number(row.day)
      const month = Number(row.month)
      if (!Number.isInteger(day) || day < 1 || day > 31) return []
      if (!Number.isInteger(month) || month < 1 || month > 12) return []
      const yearRaw = row.year
      const year = yearRaw == null || yearRaw === '' ? null : Number(yearRaw)
      if (year != null && (!Number.isInteger(year) || year < 1900 || year > 2100)) return []
      const title = String(row.title || '').trim()
      if (!title) return []
      return [{
        id: String(row.id || `md_${index}`),
        title,
        day,
        month,
        year,
        forWhom: String(row.forWhom || '').trim(),
      }]
    })
  } catch {
    return []
  }
}

export function serializeFlowerMemorableDates(items: FlowerMemorableDate[]): string {
  return JSON.stringify(items.map(item => ({
    id: item.id,
    title: item.title,
    day: item.day,
    month: item.month,
    year: item.year,
    forWhom: item.forWhom,
  })))
}

export function parseFlowerClientRecipients(raw: unknown): FlowerClientRecipient[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((item, index) => {
      if (!item || typeof item !== 'object') return []
      const row = item as Record<string, unknown>
      const name = String(row.name || '').trim()
      if (!name) return []
      return [{
        id: String(row.id || `rc_${index}`),
        name,
        phone: String(row.phone || '').trim(),
        address: String(row.address || '').trim(),
      }]
    })
  } catch {
    return []
  }
}

export function serializeFlowerClientRecipients(items: FlowerClientRecipient[]): string {
  return JSON.stringify(items)
}

export function parseFlowerReminderDismissals(raw: unknown): Record<string, true> {
  if (typeof raw !== 'string' || !raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    const out: Record<string, true> = {}
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value) out[key] = true
    }
    return out
  } catch {
    return {}
  }
}

export function serializeFlowerReminderDismissals(map: Record<string, true>): string {
  return JSON.stringify(map)
}

export function flowerReminderDismissalKey(dateId: string, year: number) {
  return `${dateId}:${year}`
}

export function flowerMemorableDayMonth(item: Pick<FlowerMemorableDate, 'day' | 'month'>): string {
  return `${String(item.day).padStart(2, '0')}.${String(item.month).padStart(2, '0')}`
}

/** Relative label for days until next occurrence. */
export function flowerRelativeDayLabel(days: number): string {
  const n = Math.trunc(days)
  if (n <= 0) return 'сегодня'
  if (n === 1) return 'завтра'
  const abs = Math.abs(n)
  const mod100 = abs % 100
  const mod10 = abs % 10
  const unit = mod100 >= 11 && mod100 <= 14 ? 'дней'
    : mod10 === 1 ? 'день'
      : mod10 >= 2 && mod10 <= 4 ? 'дня'
        : 'дней'
  return `через ${abs} ${unit}`
}

/** Age on the next occurrence when birth/event year is known. */
export function flowerMemorableAgeHint(item: FlowerMemorableDate, fromDay = FLOWER_TODAY_DAY): string | null {
  if (item.year == null) return null
  const next = flowerNextMemorableOccurrence(item, fromDay)
  const nextYear = Number(next.slice(0, 4))
  if (!Number.isFinite(nextYear)) return null
  const age = nextYear - item.year
  if (age < 1 || age > 130) return null
  return `исполнится ${age}`
}

/** Day.month · relative (+ optional age). Never shows «05.12.1988» as the next date. */
export function flowerMemorableDateLabel(item: FlowerMemorableDate, fromDay = FLOWER_TODAY_DAY): string {
  const next = flowerNextMemorableOccurrence(item, fromDay)
  const days = flowerDaysUntil(next, fromDay)
  const parts = [flowerMemorableDayMonth(item), flowerRelativeDayLabel(days)]
  const age = flowerMemorableAgeHint(item, fromDay)
  if (age) parts.push(age)
  return parts.join(' · ')
}

export function flowerMemorableDateSummary(item: FlowerMemorableDate, fromDay = FLOWER_TODAY_DAY): string {
  return `${item.title} · ${flowerMemorableDateLabel(item, fromDay)}`
}

/** Next occurrence on/after `fromDay` (YYYY-MM-DD), using local calendar. */
export function flowerNextMemorableOccurrence(item: FlowerMemorableDate, fromDay = FLOWER_TODAY_DAY): string {
  const [y, m, d] = fromDay.split('-').map(Number)
  const year = y!
  const thisYear = `${year}-${String(item.month).padStart(2, '0')}-${String(item.day).padStart(2, '0')}`
  if (thisYear >= fromDay) return thisYear
  return `${year + 1}-${String(item.month).padStart(2, '0')}-${String(item.day).padStart(2, '0')}`
}

export function flowerDaysUntil(isoDay: string, fromDay = FLOWER_TODAY_DAY): number {
  const from = new Date(`${fromDay}T12:00:00`)
  const to = new Date(`${isoDay}T12:00:00`)
  return Math.round((to.getTime() - from.getTime()) / 86_400_000)
}

/** Reminder window: today … today+3 inclusive. */
export function flowerMemorableInReminderWindow(item: FlowerMemorableDate, fromDay = FLOWER_TODAY_DAY): boolean {
  const next = flowerNextMemorableOccurrence(item, fromDay)
  const days = flowerDaysUntil(next, fromDay)
  return days >= 0 && days <= 3
}

export function flowerNearestMemorable(items: FlowerMemorableDate[], fromDay = FLOWER_TODAY_DAY): FlowerMemorableDate | null {
  if (!items.length) return null
  let best: FlowerMemorableDate | null = null
  let bestDay = ''
  for (const item of items) {
    const next = flowerNextMemorableOccurrence(item, fromDay)
    if (!best || next < bestDay) {
      best = item
      bestDay = next
    }
  }
  return best
}

export function flowerNewId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`
}

export function flowerOccasionFromCheckout(input: {
  title?: string
  date?: string
}): FlowerMemorableDate | null {
  const title = String(input.title || '').trim()
  const date = String(input.date || '').trim()
  if (!title || !date) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  if (!match) return null
  return {
    id: flowerNewId('md'),
    title,
    year: null,
    month: Number(match[2]),
    day: Number(match[3]),
    forWhom: '',
  }
}

export { FLOWER_TODAY_DAY, flowerTodayNow }
