import type { PlanId } from './plans'
import { PLANS, DEFAULT_PLAN, isPlanId } from './plans'

/**
 * Лимиты встроенной модели GigaChat по тарифу.
 *
 * **Единственный конфиг** чисел: меняйте таблицу `AI_PLAN_LIMITS` ниже —
 * остальной код только читает её. Отдельно от `PlanLimits` намеренно:
 * расход строк/файлов считается иначе, а запросы к ИИ — накопительный
 * счётчик за календарный месяц (Москва). Когда активна своя модель,
 * эти потолки не применяются.
 */

export type AiPlanLimits = {
  /** Запросы к встроенной модели за календарный месяц (Москва). */
  requestsPerMonth: number
  /** Токены (prompt + completion) за тот же период. */
  tokensPerMonth: number
}

/** ← правьте здесь, без правок логики учёта. */
export const AI_PLAN_LIMITS: Record<PlanId, AiPlanLimits> = {
  free: { requestsPerMonth: 50, tokensPerMonth: 100_000 },
  start: { requestsPerMonth: 500, tokensPerMonth: 1_000_000 },
  business: { requestsPerMonth: 2_000, tokensPerMonth: 5_000_000 },
  scale: { requestsPerMonth: 10_000, tokensPerMonth: 25_000_000 },
}

export function aiLimitsOf(planId: unknown): AiPlanLimits {
  return AI_PLAN_LIMITS[isPlanId(planId) ? planId : DEFAULT_PLAN]
}

/** Ключ периода YYYY-MM в часовом поясе Москвы. */
export function aiPeriodKey(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  if (!year || !month) {
    return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  }
  return `${year}-${month}`
}

/**
 * Дата сброса лимита: 00:00 следующего месяца по Москве, как ISO UTC.
 * Передаём «день» периода (YYYY-MM) и считаем первый день следующего.
 */
export function aiPeriodResetsAt(periodKey: string): Date {
  const [yearRaw, monthRaw] = periodKey.split('-')
  const year = Number(yearRaw)
  const month = Number(monthRaw)
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    const fallback = new Date()
    fallback.setUTCMonth(fallback.getUTCMonth() + 1, 1)
    fallback.setUTCHours(0, 0, 0, 0)
    return fallback
  }
  // Moscow is UTC+3 without DST. First day of next month 00:00 MSK = 21:00 UTC previous day.
  const nextMonth = month === 12 ? 1 : month + 1
  const nextYear = month === 12 ? year + 1 : year
  return new Date(Date.UTC(nextYear, nextMonth - 1, 1, -3, 0, 0, 0))
}

export type AiLimitDetails = {
  code: 'AI_REQUEST_LIMIT' | 'AI_TOKEN_LIMIT'
  plan: PlanId
  requestsUsed: number
  requestsLimit: number
  tokensUsed: number
  tokensLimit: number
  resetsAt: string
}

export function explainAiLimit(details: AiLimitDetails): string {
  const planName = PLANS[details.plan]?.name ?? PLANS[DEFAULT_PLAN].name
  const reset = formatResetDay(details.resetsAt)
  if (details.code === 'AI_REQUEST_LIMIT') {
    return (
      `На тарифе «${planName}» закончились запросы к встроенной модели GigaChat: ` +
      `${details.requestsUsed.toLocaleString('ru-RU')} из ${details.requestsLimit.toLocaleString('ru-RU')}. ` +
      `Лимит обновится ${reset}. Подключите свою модель или перейдите на другой тариф.`
    )
  }
  return (
    `На тарифе «${planName}» закончились токены встроенной модели GigaChat: ` +
    `${details.tokensUsed.toLocaleString('ru-RU')} из ${details.tokensLimit.toLocaleString('ru-RU')}. ` +
    `Лимит обновится ${reset}. Подключите свою модель или перейдите на другой тариф.`
  )
}

function formatResetDay(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'в следующем месяце'
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Moscow',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}
