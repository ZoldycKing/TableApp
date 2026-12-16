import { aiUsagePeriods, db, workspaces } from '@tableapp/db'
import {
  aiLimitsOf,
  aiPeriodKey,
  aiPeriodResetsAt,
  explainAiLimit,
  type AiLimitDetails,
  type AiUsageSnapshot,
  type PlanId,
} from '@tableapp/schema'
import { and, eq, sql } from 'drizzle-orm'
import { AiError } from './errors'
import { activePlan } from '@/lib/plan'

/**
 * Учёт расхода встроенной GigaChat.
 *
 * Резервирование атомарное: два параллельных запроса не проскочат потолок.
 * Своя модель сюда не пишет — лимит на неё не действует.
 */

export async function aiUsageSnapshot(workspaceId: string): Promise<AiUsageSnapshot & { planId: PlanId }> {
  const plan = await activePlan(workspaceId)
  const limits = aiLimitsOf(plan.id)
  const periodKey = aiPeriodKey()
  const [row] = await db
    .select()
    .from(aiUsagePeriods)
    .where(and(eq(aiUsagePeriods.workspaceId, workspaceId), eq(aiUsagePeriods.periodKey, periodKey)))
    .limit(1)

  return {
    planId: plan.id,
    requestsUsed: row?.requestsUsed ?? 0,
    requestsLimit: limits.requestsPerMonth,
    tokensUsed: row?.tokensUsed ?? 0,
    tokensLimit: limits.tokensPerMonth,
    resetsAt: aiPeriodResetsAt(periodKey).toISOString(),
    periodKey,
  }
}

/**
 * Зарезервировать один запрос (и опционально оценку токенов) до вызова модели.
 * После ответа дописываем фактические токены через `commitAiTokens`.
 */
export async function reserveAiRequest(
  workspaceId: string,
  estimatedTokens = 1,
): Promise<{ periodKey: string; planId: PlanId }> {
  const plan = await activePlan(workspaceId)
  const limits = aiLimitsOf(plan.id)
  const periodKey = aiPeriodKey()
  const now = new Date()

  await db
    .insert(aiUsagePeriods)
    .values({
      workspaceId,
      periodKey,
      requestsUsed: 0,
      tokensUsed: 0,
      updatedAt: now,
    })
    .onConflictDoNothing()

  const updated = await db.execute(sql`
    update ai_usage_periods
    set
      requests_used = requests_used + 1,
      tokens_used = tokens_used + ${estimatedTokens},
      updated_at = ${now}
    where workspace_id = ${workspaceId}
      and period_key = ${periodKey}
      and requests_used + 1 <= ${limits.requestsPerMonth}
      and tokens_used + ${estimatedTokens} <= ${limits.tokensPerMonth}
    returning requests_used, tokens_used
  `)

  const rows = Array.isArray(updated)
    ? updated
    : Array.isArray((updated as { rows?: unknown }).rows)
      ? (updated as { rows: unknown[] }).rows
      : []
  const row = rows[0] as { requests_used?: number; tokens_used?: number } | undefined

  if (!row) {
    const snap = await aiUsageSnapshot(workspaceId)
    const details = limitDetails(plan.id, snap)
    throw new AiError('LIMIT_REACHED', explainAiLimit(details), details)
  }

  return { periodKey, planId: plan.id }
}

/** Поправить оценку токенов до фактической после ответа модели. */
export async function commitAiTokens(
  workspaceId: string,
  periodKey: string,
  estimatedTokens: number,
  actualTokens: number,
): Promise<void> {
  const delta = actualTokens - estimatedTokens
  if (delta === 0) return
  const now = new Date()
  if (delta > 0) {
    await db
      .update(aiUsagePeriods)
      .set({
        tokensUsed: sql`${aiUsagePeriods.tokensUsed} + ${delta}`,
        updatedAt: now,
      })
      .where(and(eq(aiUsagePeriods.workspaceId, workspaceId), eq(aiUsagePeriods.periodKey, periodKey)))
    return
  }
  // Вернули лишнее — не уходим ниже нуля.
  await db.execute(sql`
    update ai_usage_periods
    set
      tokens_used = greatest(0, tokens_used + ${delta}),
      updated_at = ${now}
    where workspace_id = ${workspaceId}
      and period_key = ${periodKey}
  `)
}

/** Откатить резерв, если вызов провайдера не состоялся. */
export async function releaseAiRequest(
  workspaceId: string,
  periodKey: string,
  estimatedTokens: number,
): Promise<void> {
  const now = new Date()
  await db.execute(sql`
    update ai_usage_periods
    set
      requests_used = greatest(0, requests_used - 1),
      tokens_used = greatest(0, tokens_used - ${estimatedTokens}),
      updated_at = ${now}
    where workspace_id = ${workspaceId}
      and period_key = ${periodKey}
  `)
}

function limitDetails(planId: PlanId, snap: AiUsageSnapshot): AiLimitDetails {
  const requestsHit = snap.requestsUsed >= snap.requestsLimit
  return {
    code: requestsHit ? 'AI_REQUEST_LIMIT' : 'AI_TOKEN_LIMIT',
    plan: planId,
    requestsUsed: snap.requestsUsed,
    requestsLimit: snap.requestsLimit,
    tokensUsed: snap.tokensUsed,
    tokensLimit: snap.tokensLimit,
    resetsAt: snap.resetsAt,
  }
}

/** Для тестов и отладки: прочитать тариф пространства без лишнего. */
export async function workspacePlanId(workspaceId: string): Promise<PlanId> {
  const [row] = await db.select({ plan: workspaces.plan }).from(workspaces).where(eq(workspaces.id, workspaceId)).limit(1)
  return (row?.plan as PlanId | undefined) ?? 'free'
}
