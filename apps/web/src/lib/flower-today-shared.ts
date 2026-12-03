import { parseHm } from './flower-delivery'
import type { FlowerOrderStatusTarget } from './flower-order-assemble'

function ruPlural(value: number, one: string, few: string, many: string) {
  const n = Math.abs(Math.trunc(value)) % 100
  if (n >= 11 && n <= 14) return many
  const digit = n % 10
  if (digit === 1) return one
  if (digit >= 2 && digit <= 4) return few
  return many
}

export const FLOWER_TODAY_DAY = '2026-12-03'
/** Stable demo clock — constructed from local components (avoids ISO TZ ambiguity). */
export const FLOWER_TODAY_NOW_ISO = '2026-12-03T10:40:00'

export function flowerTodayNow(): Date {
  return new Date(2026, 11, 3, 10, 40, 0, 0)
}

export const BOARD_COLUMNS: readonly FlowerOrderStatusTarget[] = [
  'new',
  'collecting',
  'ready',
  'delivery',
  'done',
]

export const BOARD_COLUMN_LABELS: Record<FlowerOrderStatusTarget, string> = {
  new: 'Новый',
  collecting: 'Собирается',
  ready: 'Готов',
  delivery: 'В доставке',
  done: 'Выполнен',
  cancelled: 'Отменён',
}

/** Minutes from midnight for slot window start; express slots resolve to current clock minutes. */
export function parseSlotStart(slotLabel: string, nowMs = flowerTodayNow().getTime()): number | null {
  const label = String(slotLabel || '').trim()
  if (!label) return null
  if (/в течение/i.test(label)) {
    const now = new Date(nowMs)
    return now.getHours() * 60 + now.getMinutes()
  }
  const start = label.split(/[–—-]/)[0]?.trim() ?? ''
  return parseHm(start)
}

export function slotStartMs(day: string, slotLabel: string, nowMs = flowerTodayNow().getTime()): number | null {
  const mins = parseSlotStart(slotLabel, nowMs)
  if (mins == null) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!match) return null
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Math.floor(mins / 60), mins % 60, 0, 0)
  return date.getTime()
}

export function formatCountdown(slotStartMs: number, nowMs: number): { text: string; overdue: boolean } {
  const diffMs = slotStartMs - nowMs
  const absMin = Math.max(1, Math.round(Math.abs(diffMs) / 60_000))
  const hours = Math.floor(absMin / 60)
  const minutes = absMin % 60
  const parts: string[] = []
  if (hours > 0) parts.push(`${hours} ${ruPlural(hours, 'ч', 'ч', 'ч')}`)
  if (minutes > 0 || !hours) parts.push(`${minutes} ${ruPlural(minutes, 'мин', 'мин', 'мин')}`)
  const chunk = parts.join(' ')
  if (diffMs >= 0) return { text: `через ${chunk}`, overdue: false }
  return { text: `просрочен на ${chunk}`, overdue: true }
}

export function flowerOrderRecipientDisplay(input: {
  clientName: string
  recipientOther: boolean
  recipientName: string
}) {
  const client = input.clientName.trim()
  const recipient = input.recipientName.trim()
  if (input.recipientOther && recipient) return recipient
  return client || recipient || '—'
}

export function flowerOrderStatusActionLabel(next: FlowerOrderStatusTarget): string | null {
  if (next === 'collecting') return 'В сборку'
  if (next === 'ready') return 'Готов'
  if (next === 'delivery') return 'В доставку'
  if (next === 'done') return 'Выполнен'
  if (next === 'cancelled') return 'Отменить'
  return null
}

export function flowerOrderNextStatus(current: FlowerOrderStatusTarget): FlowerOrderStatusTarget | null {
  if (current === 'new') return 'collecting'
  if (current === 'collecting') return 'ready'
  if (current === 'ready') return 'delivery'
  if (current === 'delivery') return 'done'
  return null
}

export function parseFlowerOrderStatusHistory(raw: string) {
  return raw.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
    const [at = '', status = '', note = ''] = line.split('\t')
    const target = status as FlowerOrderStatusTarget
    return {
      at,
      status: target,
      label: BOARD_COLUMN_LABELS[target] ?? status,
      note: note.trim(),
    }
  })
}