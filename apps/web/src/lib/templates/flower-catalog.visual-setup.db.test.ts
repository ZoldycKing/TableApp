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

const userId = 'usr_flowercatalogvisual'
const workspaceId = 'wsp_flowercatalogvisual'
const ownerEmail = 'owner-flower-catalog@example.invalid'
const staffEmail = 'florist-catalog@example.invalid'
const ownerSessionId = 'ses_flowercatalog_owner'
const staffSessionId = 'ses_flowercatalog_staff'
const identity = vi.hoisted(() => ({ member: null as import('../session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('../session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower catalog+delivery visual setup', () => {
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
    await database.db.insert(database.workspaces).values({ id: workspaceId, ownerId: userId, name: 'Flower Catalog', slug: 'flower-catalog', plan: 'business' })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({ id: 'ses_flowercatalog_ws', userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
    await database.db.insert(database.staffSessions).values([
      { id: ownerSessionId, email: ownerEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
      { id: staffSessionId, email: staffEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
    ])
  })

  it('installs published flower app for catalog/delivery shots and writes /tmp/flower-catalog.json', async () => {
    identity.member = { userId, workspaceId, workspaceName: 'Flower Catalog', email: ownerEmail, name: 'Анна Цветкова', role: 'owner' }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, installed.appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    expect(read.app.flower?.catalogScreenId).toBeTruthy()
    expect(read.app.flower?.delivery?.slots?.length).toBeGreaterThan(0)
    expect(read.app.flower?.catalogCategories?.length).toBeGreaterThan(0)
    expect(read.app.flower?.itemRetailPriceFieldId).toBeTruthy()
    const catalog = read.app.screens.find(screen => screen.id === read.app.flower!.catalogScreenId)
    const storefront = read.app.screens.find(screen => screen.id === read.app.flower!.storefrontScreenId)
    const checkout = read.app.screens.find(screen => screen.id === read.app.flower!.checkoutScreenId)
    const orders = read.app.screens.find(screen => screen.id === read.app.flower!.ordersScreenId)
    const kassa = read.app.screens.find(screen => screen.id === read.app.flower!.kassaScreenId)
    const delivery = read.app.screens.find(screen => screen.id === read.app.flower!.deliveryScreenId)
    expect(catalog?.name).toBe('Товары')
    expect(delivery?.name).toBe('Доставка')
    expect(storefront).toBeTruthy()
    expect(checkout).toBeTruthy()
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
    writeFileSync('/tmp/flower-catalog.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      staffCookie: `tableapp_staff=${staffSessionId}`,
      workspaceCookie: 'tableapp_workspace=wsp_flowercatalogvisual',
      sessionCookie: 'tableapp_session=ses_flowercatalog_ws',
      catalogUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${catalog!.id}`,
      deliveryUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${delivery!.id}`,
      storefrontUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${storefront!.id}`,
      checkoutUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${checkout!.id}`,
      ordersUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${orders!.id}`,
      kassaUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${kassa!.id}`,
      editorUrl: `http://127.0.0.1:3917/apps/${installed.appId}`,
      homeUrl: `http://127.0.0.1:3917/a/${installed.appSlug}`,
    }, null, 2))
  })
})
