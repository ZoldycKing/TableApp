import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { GUEST_AI_MIN_FILL_MS, GUEST_AI_MAX_FILL_MS } from './config'

function secret(): string {
  return process.env.AUTH_SECRET?.trim() || process.env.AI_SECRETS_KEY?.trim() || 'dev-guest-ai-secret'
}

export function hashIp(ip: string): string {
  return createHash('sha256').update(`guest-ai-ip:${secret()}:${ip}`).digest('hex').slice(0, 40)
}

export function hashClaimToken(token: string): string {
  return createHmac('sha256', secret()).update(`guest-claim:${token}`).digest('hex')
}

export function newClaimToken(): string {
  return randomBytes(24).toString('base64url')
}

export function claimTokensEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

/**
 * Антибот: honeypot пустой + startedAt в разумном окне.
 * Имена полей совместимы с типичной формой лендинга.
 */
export function checkGuestAntibot(input: {
  honeypot?: string | null
  startedAt?: string | null
  now?: number
}): { ok: true } | { ok: false; error: string } {
  const honey = (input.honeypot ?? '').trim()
  if (honey) return { ok: false, error: 'Запрос отклонён' }

  const raw = input.startedAt
  if (!raw || typeof raw !== 'string') return { ok: false, error: 'Обновите страницу и попробуйте снова' }
  const started = Date.parse(raw)
  if (!Number.isFinite(started)) return { ok: false, error: 'Обновите страницу и попробуйте снова' }
  const now = input.now ?? Date.now()
  const age = now - started
  if (age < GUEST_AI_MIN_FILL_MS) return { ok: false, error: 'Подождите секунду и отправьте снова' }
  if (age > GUEST_AI_MAX_FILL_MS) return { ok: false, error: 'Сессия формы устарела. Обновите страницу' }
  return { ok: true }
}

export function clientIpFromHeaders(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (forwarded) return forwarded.slice(0, 80)
  const real = headers.get('x-real-ip')?.trim()
  if (real) return real.slice(0, 80)
  return '0.0.0.0'
}

/** День и час по Москве — как у лимитов встроенной модели. */
export function moscowDayKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function moscowHourKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '00'
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}`
}
