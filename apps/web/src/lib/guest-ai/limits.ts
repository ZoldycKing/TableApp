import { db, guestAiDaily, guestAiIpHourly } from '@tableapp/db'
import { and, eq, sql } from 'drizzle-orm'
import { guestAiDailyLimit, guestAiIpHourlyLimit } from './config'
import { moscowDayKey, moscowHourKey } from './security'

export async function reserveGuestIpDraft(ipHash: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const hourKey = moscowHourKey()
  const limit = guestAiIpHourlyLimit()
  const now = new Date()
  const nowIso = now.toISOString()
  await db
    .insert(guestAiIpHourly)
    .values({ ipHash, hourKey, draftsCreated: 0, updatedAt: now })
    .onConflictDoNothing()

  const updated = await db.execute(sql`
    update guest_ai_ip_hourly
    set drafts_created = drafts_created + 1, updated_at = ${nowIso}::timestamptz
    where ip_hash = ${ipHash}
      and hour_key = ${hourKey}
      and drafts_created + 1 <= ${limit}
    returning drafts_created
  `)
  const rows = Array.isArray(updated)
    ? updated
    : Array.isArray((updated as { rows?: unknown }).rows)
      ? (updated as { rows: unknown[] }).rows
      : []
  if (!rows[0]) {
    return { ok: false, error: 'Слишком много запросов с вашего адреса. Попробуйте позже' }
  }
  return { ok: true }
}

export async function reserveGuestDailyReply(): Promise<{ ok: true; dayKey: string } | { ok: false; error: string }> {
  const dayKey = moscowDayKey()
  const limit = guestAiDailyLimit()
  const now = new Date()
  const nowIso = now.toISOString()
  await db
    .insert(guestAiDaily)
    .values({ dayKey, repliesUsed: 0, updatedAt: now })
    .onConflictDoNothing()

  const updated = await db.execute(sql`
    update guest_ai_daily
    set replies_used = replies_used + 1, updated_at = ${nowIso}::timestamptz
    where day_key = ${dayKey}
      and replies_used + 1 <= ${limit}
    returning replies_used
  `)
  const rows = Array.isArray(updated)
    ? updated
    : Array.isArray((updated as { rows?: unknown }).rows)
      ? (updated as { rows: unknown[] }).rows
      : []
  if (!rows[0]) {
    return { ok: false, error: 'Сегодня лимит бесплатных ответов ИИ исчерпан. Зарегистрируйтесь, чтобы продолжить' }
  }
  return { ok: true, dayKey }
}

export async function releaseGuestDailyReply(dayKey: string): Promise<void> {
  const nowIso = new Date().toISOString()
  await db.execute(sql`
    update guest_ai_daily
    set replies_used = greatest(0, replies_used - 1), updated_at = ${nowIso}::timestamptz
    where day_key = ${dayKey}
  `)
}

export async function guestDailyUsed(dayKey = moscowDayKey()): Promise<number> {
  const [row] = await db.select().from(guestAiDaily).where(eq(guestAiDaily.dayKey, dayKey)).limit(1)
  return row?.repliesUsed ?? 0
}

export async function guestIpUsed(ipHash: string, hourKey = moscowHourKey()): Promise<number> {
  const [row] = await db
    .select()
    .from(guestAiIpHourly)
    .where(and(eq(guestAiIpHourly.ipHash, ipHash), eq(guestAiIpHourly.hourKey, hourKey)))
    .limit(1)
  return row?.draftsCreated ?? 0
}
