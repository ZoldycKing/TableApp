import { describe, expect, it } from 'vitest'
import {
  AI_PLAN_LIMITS,
  aiLimitsOf,
  aiPeriodKey,
  aiPeriodResetsAt,
  explainAiLimit,
} from './ai-plans'
import { PLAN_ORDER, PLANS } from './plans'

describe('лимиты ИИ по тарифу', () => {
  it('есть у каждого тарифа и растут вместе с линейкой', () => {
    for (const id of PLAN_ORDER) {
      expect(AI_PLAN_LIMITS[id].requestsPerMonth).toBeGreaterThan(0)
      expect(AI_PLAN_LIMITS[id].tokensPerMonth).toBeGreaterThan(0)
    }
    for (let i = 1; i < PLAN_ORDER.length; i += 1) {
      const before = AI_PLAN_LIMITS[PLAN_ORDER[i - 1]!]
      const after = AI_PLAN_LIMITS[PLAN_ORDER[i]!]
      expect(after.requestsPerMonth).toBeGreaterThan(before.requestsPerMonth)
      expect(after.tokensPerMonth).toBeGreaterThan(before.tokensPerMonth)
    }
  })

  it('неизвестный тариф даёт бесплатный лимит', () => {
    expect(aiLimitsOf('нет такого')).toEqual(AI_PLAN_LIMITS.free)
    expect(aiLimitsOf(null).requestsPerMonth).toBe(PLANS.free ? AI_PLAN_LIMITS.free.requestsPerMonth : 50)
  })
})

describe('период учёта', () => {
  it('ключ периода — YYYY-MM по Москве', () => {
    // 2026-03-15 12:00 UTC = 15:00 MSK → март.
    expect(aiPeriodKey(new Date('2026-03-15T12:00:00.000Z'))).toBe('2026-03')
    // 2026-03-31 22:00 UTC = 01:00 1 апреля MSK → апрель.
    expect(aiPeriodKey(new Date('2026-03-31T22:00:00.000Z'))).toBe('2026-04')
  })

  it('сброс — начало следующего месяца по Москве', () => {
    const reset = aiPeriodResetsAt('2026-03')
    expect(aiPeriodKey(reset)).toBe('2026-04')
    // 00:00 MSK 1 апреля = 21:00 UTC 31 марта.
    expect(reset.toISOString()).toBe('2026-03-31T21:00:00.000Z')
  })
})

describe('объяснение лимита', () => {
  it('говорит по-русски про запросы и дату сброса', () => {
    const text = explainAiLimit({
      code: 'AI_REQUEST_LIMIT',
      plan: 'free',
      requestsUsed: 50,
      requestsLimit: 50,
      tokensUsed: 10,
      tokensLimit: 100_000,
      resetsAt: '2026-03-31T21:00:00.000Z',
    })
    expect(text).toMatch(/GigaChat/)
    expect(text).toMatch(/Бесплатный/)
    expect(text).toMatch(/01\.04\.2026|1\.04\.2026/)
  })
})
