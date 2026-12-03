import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { flowerDayBouquetActive, flowerDayBouquetPrice, parseFlowerPhotoStatus } from './flower-extras-shared'
import { FLOWER_TODAY_DAY } from './flower-today-shared'

const envCandidates = [
  resolve(import.meta.dirname, '../../.env'),
  resolve(import.meta.dirname, '../../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}

const userId = 'usr_flowerextras'
const workspaceId = 'wsp_flowerextras'
const ownerEmail = 'owner-flower-extras@example.invalid'
const identity = vi.hoisted(() => ({ member: null as import('./session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('./session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower extras db', () => {
  let database: typeof import('@tableapp/db')
  let actions: typeof import('../app/template-actions')
  let extras: typeof import('./flower-extras')
  let writeRows: typeof import('./row-mutations').writeRows
  let appId = ''
  let slug = ''

  beforeAll(async () => {
    database = await import('@tableapp/db')
    actions = await import('../app/template-actions')
    extras = await import('./flower-extras')
    ;({ writeRows } = await import('./row-mutations'))
    const { SESSION_TTL_MS } = await import('./auth')
    await database.db.delete(database.apps).where(eq(database.apps.workspaceId, workspaceId))
    await database.db.delete(database.tables).where(eq(database.tables.workspaceId, workspaceId))
    await database.db.delete(database.workspaceMembers).where(eq(database.workspaceMembers.workspaceId, workspaceId))
    await database.db.delete(database.workspaces).where(eq(database.workspaces.id, workspaceId))
    await database.db.delete(database.sessions).where(eq(database.sessions.userId, userId))
    await database.db.delete(database.users).where(eq(database.users.id, userId))
    await database.db.insert(database.users).values({ id: userId, email: ownerEmail })
    await database.db.insert(database.workspaces).values({ id: workspaceId, ownerId: userId, name: 'Flower Extras', slug: 'flower-extras', plan: 'business' })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({ id: 'ses_flowerextras', userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
    identity.member = { userId, workspaceId, workspaceName: 'Flower Extras', email: ownerEmail, name: 'Анна', role: 'owner' }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return
    appId = installed.appId
    slug = installed.appSlug
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [{ email: ownerEmail, roleIds: ['owner'] as string[], company: '' }],
      },
    }
    await database.db.update(database.apps).set({ published, draft: published, publishedAt: new Date() }).where(eq(database.apps.id, appId))
  })

  it('loads photo page by unguessable token without auth', async () => {
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, appId))
    const read = readAppDefinition(record!.published)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const flower = read.app.flower!
    expect(flower.orderPhotoTokenFieldId).toBeTruthy()
    const orders = await database.db.select().from(database.rows).where(and(eq(database.rows.tableId, flower.ordersTableId!), isNull(database.rows.deletedAt)))
    const withToken = orders.find(row => String((row.data as Record<string, unknown>)[flower.orderPhotoTokenFieldId!] ?? '').startsWith('demo_photo_token_'))
    expect(withToken).toBeTruthy()
    const token = String((withToken!.data as Record<string, unknown>)[flower.orderPhotoTokenFieldId!])
    const loaded = await extras.loadFlowerPhotoByToken({ tx: database.db as never }, read.app, token)
    expect(loaded).toBeTruthy()
    expect(loaded!.number).toBeTruthy()
    expect(loaded!.status).toBe('sent')
    const miss = await extras.loadFlowerPhotoByToken({ tx: database.db as never }, read.app, 'no-such-token')
    expect(miss).toBeNull()
  })

  it('expires bouquet of the day and prices with discount for write-off path', async () => {
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, appId))
    const read = readAppDefinition(record!.published)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const flower = read.app.flower!
    const bouquets = await database.db.select().from(database.rows).where(and(eq(database.rows.tableId, flower.bouquetsTableId!), isNull(database.rows.deletedAt)))
    const day = bouquets.find(row => flowerDayBouquetActive((row.data as Record<string, unknown>)[flower.bouquetDayDateFieldId!] as string, FLOWER_TODAY_DAY))
    expect(day).toBeTruthy()
    const data = day!.data as Record<string, unknown>
    const base = Number(data[flower.bouquetBasePriceFieldId!])
    const discount = Number(data[flower.bouquetDayDiscountFieldId!])
    const price = Number(data[flower.bouquetPriceFieldId!])
    expect(flowerDayBouquetPrice(base, discount)).toBe(price)
    expect(flowerDayBouquetActive(String(data[flower.bouquetDayDateFieldId!]).slice(0, 10), '2026-12-04')).toBe(false)
    // Selling uses normal order + assemble FIFO; composition is present for write-off.
    expect(String(data[flower.bouquetCompositionFieldId!] || '')).toContain('lines')
  })
})
