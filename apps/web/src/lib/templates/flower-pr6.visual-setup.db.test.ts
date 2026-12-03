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

const userId = 'usr_flowerpr6visual'
const workspaceId = 'wsp_flowerpr6visual'
const ownerEmail = 'owner-flower-pr6@example.invalid'
const staffEmail = 'florist-pr6@example.invalid'
const ownerSessionId = 'ses_flowerpr6_owner'
const staffSessionId = 'ses_flowerpr6_staff'
const identity = vi.hoisted(() => ({ member: null as import('../session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('../session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower PR6 visual setup', () => {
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
    await database.db.delete(database.staffSessions).where(eq(database.staffSessions.email, staffEmail))
    await database.db.delete(database.sessions).where(eq(database.sessions.userId, userId))
    await database.db.delete(database.users).where(eq(database.users.id, userId))
    await database.db.insert(database.users).values({ id: userId, email: ownerEmail })
    await database.db.insert(database.workspaces).values({ id: workspaceId, ownerId: userId, name: 'Flower PR6', slug: 'flower-pr6', plan: 'business' })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({ id: 'ses_flowerpr6_ws', userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
    await database.db.insert(database.staffSessions).values([
      { id: ownerSessionId, email: ownerEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
      { id: staffSessionId, email: staffEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
    ])
  })

  it('installs published flower app with Сегодня/Заказы and writes /tmp/flower-pr6.json', async () => {
    identity.member = { userId, workspaceId, workspaceName: 'Flower PR6', email: ownerEmail, name: 'Анна Цветкова', role: 'owner' }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, installed.appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    expect(read.app.flower?.todayScreenId).toBeTruthy()
    expect(read.app.flower?.ordersScreenId).toBeTruthy()
    expect(read.app.flower?.orderStockTakeFieldId).toBeTruthy()
    expect(read.app.flower?.orderStatusInDelivery).toBeTruthy()
    expect(read.app.flower?.orderStatusDone).toBeTruthy()
    expect(read.app.homeScreenId).toBe(read.app.flower!.todayScreenId)
    const today = read.app.screens.find(screen => screen.id === read.app.flower!.todayScreenId)
    const orders = read.app.screens.find(screen => screen.id === read.app.flower!.ordersScreenId)
    const delivery = read.app.screens.find(screen => screen.id === read.app.flower!.deliveryScreenId)
    expect(today?.menuLabel).toBe('Сегодня')
    expect(orders?.menuLabel).toBe('Заказы')
    expect(delivery).toBeTruthy()
    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [
          { email: ownerEmail, roleIds: ['owner'] as string[], company: '' },
          { email: staffEmail, roleIds: ['staff'] as string[], company: '' },
        ],
      },
    }
    await database.db.update(database.apps).set({ published, draft: published, publishedAt: new Date() }).where(eq(database.apps.id, installed.appId))
    writeFileSync('/tmp/flower-pr6.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      staffCookie: `tableapp_staff=${staffSessionId}`,
      todayUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${today!.id}`,
      ordersUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${orders!.id}`,
      deliveryUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${delivery!.id}`,
      homeUrl: `http://127.0.0.1:3917/a/${installed.appSlug}`,
      todayScreenId: today!.id,
      ordersScreenId: orders!.id,
      deliveryScreenId: delivery!.id,
    }, null, 2))
  })
})
