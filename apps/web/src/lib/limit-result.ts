import {
  LIMIT_REACHED,
  limitReachedBrief,
  type PlanId,
  type PlanLimitDetails,
  type UsageKind,
} from '@tableapp/schema'

/**
 * Отказ действия из‑за потолка тарифа.
 * Клиент смотрит на `code === 'LIMIT_REACHED'` и открывает окно тарифов.
 *
 * Только schema — без `@/lib/limits` / postgres: этот модуль импортируют
 * client components.
 */
export type LimitReachedFailure = {
  ok: false
  error: string
  code: typeof LIMIT_REACHED
  resource: UsageKind
  plan: PlanId
  used: number
  limit: number
  nextPlan: PlanId | null
}

export function isLimitReachedFailure(value: unknown): value is LimitReachedFailure {
  return Boolean(
    value
    && typeof value === 'object'
    && (value as LimitReachedFailure).ok === false
    && (value as LimitReachedFailure).code === LIMIT_REACHED
    && typeof (value as LimitReachedFailure).resource === 'string',
  )
}

export function limitFailureFromDetails(details: PlanLimitDetails): LimitReachedFailure {
  return {
    ok: false,
    error: limitReachedBrief(details),
    code: LIMIT_REACHED,
    resource: details.resource,
    plan: details.plan,
    used: details.used,
    limit: details.limit,
    nextPlan: details.nextPlan,
  }
}
