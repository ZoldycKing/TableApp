import { isPlanLimitError, type PlanLimitError } from '@/lib/limits'
import { limitFailureFromDetails, type LimitReachedFailure } from '@/lib/limit-result'

export function limitFailureFromError(error: PlanLimitError): LimitReachedFailure {
  return limitFailureFromDetails(error.details)
}

/** Если это потолок — структурированный отказ, иначе обычная строка ошибки. */
export function asActionLimitFailure(
  error: unknown,
): LimitReachedFailure | { ok: false; error: string } | null {
  if (isPlanLimitError(error)) return limitFailureFromError(error)
  return null
}
