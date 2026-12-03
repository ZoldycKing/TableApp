import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { eq } from 'drizzle-orm'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it, vi } from 'vitest'

const envCandidates = [
  resolve(import.meta.dirname, '../../../.env'),
  resolve(import.meta.dirname, '../../../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}

const userId = 'usr_flowerpr8visual'
const workspaceId = 'wsp_flowerpr8visual'
const ownerEmail = 'owner-flower-pr8@example.invalid'
const ownerSessionId = 'ses_flowerpr8_owner'
const identity = vi.hoisted(() => ({ member: null as import('../session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('../session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower PR8 visual setup', () => {
  let database: typeof import('@tableapp/db')
  let actions: typeof import('../../app/template-actions')

  beforeAll(async () => {
    database = await import('@tableapp/db')
    actions = await import('../../app/template-actions')
    const { SESSION_TTL_MS } = await import('../auth')
    await database.db.delete(database.apps).where(eq(database.apps.workspaceId, workspaceId))
    await database.db.delete(database.tables).where(eq(database.tables.workspaceId, workspaceId))
    await database.db.delete(database.workspaceMembers).where(eq(database.workspaceMembers.workspaceId, workspaceId))
    await database.db.delete(database.workspaces).where(eq(database.workspaces.id, workspaceId))
    await database.db.delete(database.staffSessions).where(eq(database.staffSessions.email, ownerEmail))
    await database.db.delete(database.sessions).where(eq(database.sessions.userId, userId))
    await database.db.delete(database.users).where(eq(database.users.id, userId))
    await database.db.insert(database.users).values({ id: userId, email: ownerEmail })
    await database.db.insert(database.workspaces).values({ id: workspaceId, ownerId: userId, name: 'Flower PR8', slug: 'flower-pr8', plan: 'business' })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({ id: 'ses_flowerpr8_ws', userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
    await database.db.insert(database.staffSessions).values({ id: ownerSessionId, email: ownerEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
  })

  it('installs flower app with reports and writes /tmp/flower-pr8.json', async () => {
    identity.member = { userId, workspaceId, workspaceName: 'Flower PR8', email: ownerEmail, name: 'Анна Цветкова', role: 'owner' }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, installed.appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    expect(read.app.flower?.reportsScreenId).toBeTruthy()
    expect(read.app.flower?.todayScreenId).toBeTruthy()
    expect(read.app.flower?.ordersScreenId).toBeTruthy()
    const reports = read.app.screens.find(screen => screen.id === read.app.flower!.reportsScreenId)
    const today = read.app.screens.find(screen => screen.id === read.app.flower!.todayScreenId)
    const orders = read.app.screens.find(screen => screen.id === read.app.flower!.ordersScreenId)
    expect(reports?.menuLabel).toBe('Отчёты')
    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [{ email: ownerEmail, roleIds: ['owner'] as string[], company: '' }],
      },
    }
    await database.db.update(database.apps).set({ published, draft: published, publishedAt: new Date() }).where(eq(database.apps.id, installed.appId))
    writeFileSync('/tmp/flower-pr8.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      reportsUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${reports!.id}`,
      todayUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${today!.id}`,
      ordersUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${orders!.id}`,
      homeUrl: `http://127.0.0.1:3917/a/${installed.appSlug}`,
      reportsScreenId: reports!.id,
      todayScreenId: today!.id,
      ordersScreenId: orders!.id,
    }, null, 2))
  })
})
