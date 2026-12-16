import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { GUEST_AI_DRAFT_TTL_MS, newId } from '@tableapp/schema'

const env = resolve(import.meta.dirname, '../../../../.env')
if (!process.env.DATABASE_URL && existsSync(env)) process.loadEnvFile(env)

vi.mock('./reply', async () => {
  const { planGuestAiReply } = await import('./plan')
  return {
    runGuestAiReply: vi.fn(async ({ text, preview }: { text: string; preview: unknown }) => ({
      ok: true as const,
      reply: planGuestAiReply({ text, preview: preview as never }),
    })),
  }
})

describe.skipIf(!process.env.DATABASE_URL)('guest AI draft claim', () => {
  let data: typeof import('@tableapp/db')
  let create: typeof import('./create')
  let claim: typeof import('./claim')
  let history: typeof import('../builder-ai/history')
  const userId = newId('user')
  const workspaceId = newId('workspace')
  const member = {
    userId,
    email: `${userId}@example.invalid`,
    workspaceId,
    workspaceName: 'Guest AI claim',
    name: 'Guest',
    role: 'owner' as const,
  }

  beforeAll(async () => {
    data = await import('@tableapp/db')
    create = await import('./create')
    claim = await import('./claim')
    history = await import('../builder-ai/history')
    await data.db.insert(data.users).values({ id: userId, email: member.email, name: member.name })
    await data.db.insert(data.workspaces).values({
      id: workspaceId,
      ownerId: userId,
      name: 'Guest AI claim',
      slug: workspaceId,
      plan: 'business',
    })
    await data.db.insert(data.workspaceMembers).values({ workspaceId, userId, role: 'owner' })
  })

  afterAll(async () => {
    if (!data) return
    await data.db.delete(data.workspaces).where(eq(data.workspaces.id, workspaceId))
    await data.db.delete(data.users).where(eq(data.users.id, userId))
    await data.sql.end()
  })

  it('создаёт черновик с CSV и после claim открывает приложение с историей чата', async () => {
    const csv = 'Клиент,Статус\nАня,Новая\nБоря,Готово\n'
    const file = new File([csv], 'leads.csv', { type: 'text/csv' })
    const created = await create.createGuestAiDraft({
      text: 'Собери приложение для заявок из этой таблицы',
      file,
      honeypot: '',
      startedAt: new Date(Date.now() - 4_000).toISOString(),
      headers: new Headers({ 'x-forwarded-for': `198.51.100.${Math.floor(Math.random() * 200)}` }),
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    const claimed = await claim.claimGuestAiDraft({
      draftId: created.draft.draftId,
      claimToken: created.draft.claimToken,
      member,
    })
    expect(claimed.ok).toBe(true)
    if (!claimed.ok) return

    const messages = await history.loadBuilderAiHistory(workspaceId, claimed.appId)
    expect(messages.map(item => item.role)).toEqual(['user', 'assistant'])
    expect(messages[0]!.content).toContain('заявок')
    expect(messages[1]!.content).toMatch(/колонки|Клиент|Статус/)
    expect(messages[1]!.content).not.toMatch(/тестового режима|Подключите встроенную/)
    expect(messages[1]!.proposal?.kind).toBe('change')
    if (messages[1]!.proposal?.kind === 'change') {
      expect(messages[1]!.proposal.operations.some(op => op.op === 'build_starter')).toBe(false)
      expect(messages[1]!.proposal.operations.some(op => op.op === 'add_collection')).toBe(true)
    }

    const [appRow] = await data.db.select().from(data.apps).where(eq(data.apps.id, claimed.appId))
    const definition = (await import('@tableapp/schema/app-definition')).readAppDefinition(appRow?.draft)
    expect(definition.ok && definition.formatVersion === 2).toBe(true)
    if (definition.ok && definition.formatVersion === 2) {
      // До «Применить» — пустая главная, без списка из стартера.
      expect(definition.app.nodes).toEqual([])
      expect(definition.app.sources).toEqual([])
    }

    const again = await claim.claimGuestAiDraft({
      draftId: created.draft.draftId,
      claimToken: created.draft.claimToken,
      member,
    })
    expect(again).toEqual({ ok: true, appId: claimed.appId, alreadyClaimed: true })

    await data.db.delete(data.apps).where(eq(data.apps.id, claimed.appId))
    await data.db.delete(data.guestAiDrafts).where(eq(data.guestAiDrafts.id, created.draft.draftId))
  }, 60_000)

  it('без файла создаёт пустое приложение и сеет чат', async () => {
    const created = await create.createGuestAiDraft({
      text: 'Нужен простой учёт клиентов',
      honeypot: '',
      startedAt: new Date(Date.now() - 4_000).toISOString(),
      headers: new Headers({ 'x-forwarded-for': `203.0.113.${Math.floor(Math.random() * 200)}` }),
    })
    expect(created.ok).toBe(true)
    if (!created.ok) return

    const [row] = await data.db.select().from(data.guestAiDrafts).where(eq(data.guestAiDrafts.id, created.draft.draftId))
    expect(row?.expiresAt.getTime()).toBeGreaterThan(Date.now() + GUEST_AI_DRAFT_TTL_MS - 60_000)

    const claimed = await claim.claimGuestAiDraft({
      draftId: created.draft.draftId,
      claimToken: created.draft.claimToken,
      member,
    })
    expect(claimed.ok).toBe(true)
    if (!claimed.ok) return

    const messages = await history.loadBuilderAiHistory(workspaceId, claimed.appId)
    expect(messages).toHaveLength(2)

    await data.db.delete(data.apps).where(inArray(data.apps.id, [claimed.appId]))
    await data.db.delete(data.guestAiDrafts).where(eq(data.guestAiDrafts.id, created.draft.draftId))
  }, 60_000)
})
