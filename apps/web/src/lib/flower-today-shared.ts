import { instantToWallClock } from '@tableapp/schema'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { parseHm } from './flower-delivery'

export type FlowerOrderStatusTarget =
  | 'new'
  | 'collecting'
  | 'ready'
  | 'delivery'
  | 'done'
  | 'cancelled'

type FlowerConfig = NonNullable<AppV2['flower']>

/** Map a choice id on the order status field back to a pipeline target. */
export function flowerOrderStatusTarget(cfg: FlowerConfig, statusId: string): FlowerOrderStatusTarget | null {
  if (statusId === cfg.orderStatusNew) return 'new'
  if (statusId === cfg.orderStatusCollecting) return 'collecting'
  if (statusId === cfg.orderStatusReady) return 'ready'
  if (statusId === cfg.orderStatusInDelivery) return 'delivery'
  if (statusId === cfg.orderStatusDone || statusId === cfg.orderStatusDelivered) return 'done'
  if (statusId === cfg.orderStatusCancelled) return 'cancelled'
  return null
}

function ruPlural(value: number, one: string, few: string, many: string) {
  const n = Math.abs(Math.trunc(value)) % 100
  if (n >= 11 && n <= 14) return many
  const digit = n % 10
  if (digit === 1) return one
  if (digit >= 2 && digit <= 4) return few
  return many
}

/** Moscow civil day used as «сегодня» across flower surfaces. */
export function flowerTodayDay(now = new Date()): string {
  return instantToWallClock(now, 'Europe/Moscow')?.date ?? instantToWallClock(now)?.date ?? '2026-12-08'
}

/** @deprecated Prefer flowerTodayDay() so the day stays aligned with the real clock. */
export const FLOWER_TODAY_DAY = flowerTodayDay()

/** Stable midday clock on the current Moscow day (avoids ISO TZ ambiguity in demos). */
export function flowerTodayNow(now = new Date()): Date {
  const day = flowerTodayDay(now)
  const [year, month, dayNum] = day.split('-').map(Number) as [number, number, number]
  return new Date(year, month - 1, dayNum, 10, 40, 0, 0)
}

export const FLOWER_TODAY_NOW_ISO = (() => {
  const at = flowerTodayNow()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}:00`
})()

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

export function parseSlotEnd(slotLabel: string): number | null {
  const label = String(slotLabel || '').trim()
  if (!label || /в течение/i.test(label)) return null
  const end = label.split(/[–—-]/)[1]?.trim() ?? ''
  return parseHm(end)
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

/** Short composition line for cards: «Классика 7 роз». */
export function flowerOrderCompositionShort(composition: string) {
  const raw = composition.trim()
  if (!raw) return ''
  const first = raw.split(/[;·|]/)[0]?.trim() ?? raw
  return first.replace(/^\d+\s*[×x]\s*/i, '').replace(/\s*—\s*.*$/, '').trim() || first
}

export function flowerOrderStatusActionLabel(next: FlowerOrderStatusTarget): string | null {
  if (next === 'collecting') return 'Начать сборку'
  if (next === 'ready') return 'Готово'
  if (next === 'delivery') return 'Отдать курьеру'
  if (next === 'done') return 'Доставлено'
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

export function flowerOrderCompletionLabel(history: string) {
  const lines = parseFlowerOrderStatusHistory(history).filter(line => line.status === 'done')
  const last = lines[lines.length - 1]
  if (!last?.at) return 'Выполнен'
  const date = new Date(last.at)
  if (!Number.isFinite(date.getTime())) return 'Выполнен'
  return `в ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
}

export type FlowerPaymentTone = 'neutral' | 'transfer' | 'paid'

export function flowerPaymentBadge(input: {
  paymentLabel: string
  status: FlowerOrderStatusTarget
}): { label: string; tone: FlowerPaymentTone } {
  const raw = input.paymentLabel.trim()
  const transfer = /перевод/i.test(raw)
  if (input.status === 'done') {
    if (transfer || /оплач/i.test(raw)) return { label: 'Оплачен', tone: 'paid' }
    return { label: 'Оплачен', tone: 'paid' }
  }
  if (transfer) return { label: 'Переводом', tone: 'transfer' }
  if (/получен/i.test(raw)) return { label: 'Оплата при получении', tone: 'neutral' }
  return { label: raw || 'Оплата', tone: 'neutral' }
}

/** Whether the demo clock sits inside this delivery slot window. */
export function flowerSlotIsCurrent(slotLabel: string, nowMs = flowerTodayNow().getTime()) {
  const now = new Date(nowMs)
  const mins = now.getHours() * 60 + now.getMinutes()
  // Express «в течение …» is always available — not a clock window to highlight.
  if (/в течение/i.test(slotLabel)) return false
  const start = parseSlotStart(slotLabel, nowMs)
  const end = parseSlotEnd(slotLabel)
  if (start == null || end == null) return false
  return mins >= start && mins < end
}
