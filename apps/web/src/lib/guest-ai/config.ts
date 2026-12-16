import {
  GUEST_AI_DEFAULT_DAILY_LIMIT,
  GUEST_AI_IP_HOURLY_LIMIT,
} from '@tableapp/schema'

export function guestAiDailyLimit(): number {
  const raw = process.env.GUEST_AI_DAILY_LIMIT?.trim()
  if (!raw) return GUEST_AI_DEFAULT_DAILY_LIMIT
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 1) return GUEST_AI_DEFAULT_DAILY_LIMIT
  return Math.min(Math.floor(n), 100_000)
}

export function guestAiIpHourlyLimit(): number {
  return GUEST_AI_IP_HOURLY_LIMIT
}

/** Минимальная задержка заполнения формы (антибот). */
export const GUEST_AI_MIN_FILL_MS = 2_500

/** Максимальный возраст startedAt. */
export const GUEST_AI_MAX_FILL_MS = 2 * 60 * 60 * 1000
