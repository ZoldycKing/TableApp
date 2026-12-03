import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { flowerDemoBouquetPng } from './flower-demo-photo'

const envCandidates = [
  resolve(import.meta.dirname, '../../../.env'),
  resolve(import.meta.dirname, '../../../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}

const userId = 'usr_flowerpr7bvisual'
const workspaceId = 'wsp_flowerpr7bvisual'
const ownerEmail = 'owner-flower-pr7b@example.invalid'
const ownerSessionId = 'ses_flowerpr7b_owner'
const DEMO_PHOTO_TOKEN = 'demo_photo_token_a7f3c9e2b1d84650af19e8c4d6b2a0f1'
const identity = vi.hoisted(() => ({ member: null as import('../session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('../session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower PR7b visual setup', () => {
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
    await database.db.insert(database.workspaces).values({ id: workspaceId, ownerId: userId, name: 'Flower PR7b', slug: 'flower-pr7b', plan: 'business' })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({ id: 'ses_flowerpr7b_ws', userId, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
    await database.db.insert(database.staffSessions).values({ id: ownerSessionId, email: ownerEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) })
  })

  it('installs flower app with extras and writes /tmp/flower-pr7b.json', async () => {
    identity.member = { userId, workspaceId, workspaceName: 'Flower PR7b', email: ownerEmail, name: 'Анна Цветкова', role: 'owner' }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, installed.appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    expect(read.app.flower?.orderPhotoFieldId).toBeTruthy()
    expect(read.app.flower?.bouquetDayDateFieldId).toBeTruthy()
    expect(read.app.flower?.bouquetOccasionsFieldId).toBeTruthy()
    const flower = read.app.flower!
    const orders = read.app.screens.find(screen => screen.id === flower.ordersScreenId)
    const today = read.app.screens.find(screen => screen.id === flower.todayScreenId)
    const storefront = read.app.screens.find(screen => screen.id === flower.storefrontScreenId)
    const bouquets = read.app.screens.find(screen => screen.id === flower.bouquetsScreenId)
    const delivery = read.app.screens.find(screen => screen.id === flower.deliveryScreenId)
    expect(orders?.menuLabel).toBe('Заказы')
    expect(flower.delivery?.slots.every(slot => slot.maxOrders == null)).toBe(true)

    const { storeAttachment } = await import('../file-upload')
    const png = await flowerDemoBouquetPng()
    const stored = await storeAttachment(workspaceId, userId, 'manual', {
      name: 'bouquet-demo.png',
      type: 'image/png',
      bytes: png,
    })
    expect(stored.scanStatus).not.toBe('infected')

    const orderRows = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.ordersTableId!),
      isNull(database.rows.deletedAt),
    ))
    const order = orderRows.find(row => String((row.data as Record<string, unknown>)[flower.orderPhotoTokenFieldId!] ?? '') === DEMO_PHOTO_TOKEN)
    expect(order).toBeTruthy()
    const photoCell = [{
      id: stored.id,
      key: stored.key,
      name: stored.name,
      mime: stored.mime,
      size: stored.size,
      width: stored.width ?? null,
      height: stored.height ?? null,
      ...(stored.scanStatus ? { scanStatus: stored.scanStatus } : {}),
    }]
    const nextData = {
      ...(order!.data as Record<string, unknown>),
      [flower.orderPhotoFieldId!]: photoCell,
    }
    await database.db.update(database.rows).set({ data: nextData }).where(eq(database.rows.id, order!.id))
    await database.db.update(database.attachments).set({
      referenced: true,
      tableId: flower.ordersTableId!,
      rowId: order!.id,
      fieldId: flower.orderPhotoFieldId!,
    }).where(eq(database.attachments.key, stored.key))

    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [{ email: ownerEmail, roleIds: ['owner'] as string[], company: '' }],
      },
    }
    await database.db.update(database.apps).set({ published, draft: published, publishedAt: new Date() }).where(eq(database.apps.id, installed.appId))
    writeFileSync('/tmp/flower-pr7b.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      ordersUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${orders!.id}`,
      todayUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${today!.id}`,
      storefrontUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${storefront!.id}`,
      bouquetsUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${bouquets!.id}`,
      deliveryUrl: `http://127.0.0.1:3917/a/${installed.appSlug}?screen=${delivery!.id}`,
      photoUrl: `http://127.0.0.1:3917/f/${installed.appSlug}/photo/${DEMO_PHOTO_TOKEN}`,
      homeUrl: `http://127.0.0.1:3917/a/${installed.appSlug}`,
      ordersScreenId: orders!.id,
      todayScreenId: today!.id,
      storefrontScreenId: storefront!.id,
      bouquetsScreenId: bouquets!.id,
      deliveryScreenId: delivery!.id,
    }, null, 2))
  })
})
