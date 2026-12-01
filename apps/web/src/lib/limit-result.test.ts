import { describe, expect, it } from 'vitest'
import { LIMIT_REACHED } from '@tableapp/schema'
import { isLimitReachedFailure, limitFailureFromDetails } from '@/lib/limit-result'

describe('LIMIT_REACHED action payload', () => {
  it('maps plan details to a client code the UI can branch on', () => {
    const details = {
      code: 'PLAN_TABLE_LIMIT' as const,
      plan: 'free' as const,
      resource: 'tables' as const,
      used: 10,
      limit: 10,
      requested: 1,
      nextPlan: 'start' as const,
    }
    const failure = limitFailureFromDetails(details)
    expect(failure.ok).toBe(false)
    expect(failure.code).toBe(LIMIT_REACHED)
    expect(failure.resource).toBe('tables')
    expect(failure.limit).toBe(10)
    expect(failure.error).toContain('На тарифе «Бесплатный» — 10 таблиц')
    expect(failure.error).toContain('на «Старт» — 30')
    expect(isLimitReachedFailure(failure)).toBe(true)
  })

  it('recognizes published-apps limit failures', () => {
    const failure = limitFailureFromDetails({
      code: 'PLAN_APP_LIMIT',
      plan: 'free',
      resource: 'publishedApps',
      used: 1,
      limit: 1,
      requested: 1,
      nextPlan: 'start',
    })
    expect(failure.code).toBe('LIMIT_REACHED')
    expect(failure.resource).toBe('publishedApps')
    expect(failure.error).toContain('приложений')
  })
})
