import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { newId } from '@tableapp/schema'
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

const userId = 'usr_floweraccountvisual'
const workspaceId = 'wsp_floweraccountvisual'
const ownerEmail = 'owner-flower-account@example.invalid'
const clientEmail = 'client-flower-account@example.invalid'
const clientPhone = '+7 900 111-22-33'
const ownerSessionId = 'ses_floweraccount_owner'
const clientSessionId = 'ses_floweraccount_client'
const identity = vi.hoisted(() => ({ member: null as import('../session').Member | null }))
vi.mock('@/lib/session', async original => ({ ...await original<typeof import('../session')>(), currentMember: async () => identity.member }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/live', () => ({ publishTable: vi.fn() }))

describe.skipIf(!process.env.DATABASE_URL)('flower account visual setup', () => {
  let database: typeof import('@tableapp/db')
  let actions: typeof import('../../app/template-actions')

  beforeAll(async () => {
    database = await import('@tableapp/db')
    actions = await import('../../app/template-actions')
    const { SESSION_TTL_MS } = await import('../auth')
    await database.db.delete(database.apps).where(eq(database.apps.workspaceId, workspaceId))
    await database.db.delete(database.tables).where(eq(database.tables.workspaceId, workspaceId))
    await database.db.delete(database.businessCustomers).where(eq(database.businessCustomers.workspaceId, workspaceId))
    await database.db.delete(database.workspaceMembers).where(eq(database.workspaceMembers.workspaceId, workspaceId))
    await database.db.delete(database.workspaces).where(eq(database.workspaces.id, workspaceId))
    for (const email of [ownerEmail, clientEmail]) {
      await database.db.delete(database.staffSessions).where(eq(database.staffSessions.email, email))
    }
    await database.db.delete(database.sessions).where(eq(database.sessions.userId, userId))
    await database.db.delete(database.users).where(eq(database.users.id, userId))
    await database.db.insert(database.users).values({ id: userId, email: ownerEmail })
    await database.db.insert(database.workspaces).values({
      id: workspaceId,
      ownerId: userId,
      name: 'Flower Account',
      slug: 'flower-account',
      plan: 'business',
    })
    await database.db.insert(database.workspaceMembers).values({ userId, workspaceId, role: 'owner' })
    await database.db.insert(database.sessions).values({
      id: 'ses_floweraccount_ws',
      userId,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
    })
    await database.db.insert(database.staffSessions).values([
      { id: ownerSessionId, email: ownerEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
      { id: clientSessionId, email: clientEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
    ])
  })

  it('installs flower app with client account fixtures and writes /tmp/flower-account.json', async () => {
    identity.member = {
      userId,
      workspaceId,
      workspaceName: 'Flower Account',
      email: ownerEmail,
      name: 'Анна Цветкова',
      role: 'owner',
    }
    const installed = await actions.applyTemplateAction('cvety')
    expect(installed.ok).toBe(true)
    if (!installed.ok) return

    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, installed.appId))
    const read = readAppDefinition(record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad flower app')
    expect(read.app.authentication.mode).toBe('verified_email')
    expect(read.app.roles.some(role => role.id === 'client')).toBe(true)
    const flower = read.app.flower!
    expect(flower.accountOrdersScreenId).toBeTruthy()
    expect(flower.accountDatesScreenId).toBeTruthy()

    const accountOrders = read.app.screens.find(screen => screen.id === flower.accountOrdersScreenId)
    const accountDates = read.app.screens.find(screen => screen.id === flower.accountDatesScreenId)
    const storefront = read.app.screens.find(screen => screen.id === flower.storefrontScreenId)
    expect(accountOrders?.menuLabel).toBe('Мои заказы')
    expect(accountDates?.menuLabel).toBe('Памятные даты')

    const { storeAttachment } = await import('../file-upload')
    const png = await flowerDemoBouquetPng()
    const stored = await storeAttachment(workspaceId, userId, 'manual', {
      name: 'bouquet-account-demo.png',
      type: 'image/png',
      bytes: png,
    })
    expect(stored.scanStatus).not.toBe('infected')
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

    const orderRows = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.ordersTableId!),
      isNull(database.rows.deletedAt),
    ))
    const clientOrders = orderRows.filter(row => {
      const data = row.data as Record<string, unknown>
      return String(data[flower.orderClientPhoneFieldId!] ?? '').includes('900 111-22-33')
        || String(data[flower.orderClientPhoneFieldId!] ?? '').includes('9001112233')
    })
    expect(clientOrders.length).toBeGreaterThanOrEqual(2)

    const [first, second] = clientOrders
    expect(first && second).toBeTruthy()
    await database.db.update(database.rows).set({
      data: {
        ...(first!.data as Record<string, unknown>),
        [flower.orderPhotoFieldId!]: photoCell,
        [flower.orderPhotoTokenFieldId!]: 'demo_account_photo_confirmed',
        [flower.orderPhotoStatusFieldId!]: 'Клиент одобрил',
        [flower.orderPhotoCommentFieldId!]: '',
      },
    }).where(eq(database.rows.id, first!.id))
    await database.db.update(database.rows).set({
      data: {
        ...(second!.data as Record<string, unknown>),
        [flower.orderPhotoFieldId!]: photoCell,
        [flower.orderPhotoTokenFieldId!]: 'demo_account_photo_sent',
        [flower.orderPhotoStatusFieldId!]: 'Фото отправлено',
        [flower.orderPhotoCommentFieldId!]: '',
      },
    }).where(eq(database.rows.id, second!.id))

    await database.db.update(database.attachments).set({
      referenced: true,
      tableId: flower.ordersTableId!,
      rowId: clientOrders[0]!.id,
      fieldId: flower.orderPhotoFieldId!,
    }).where(eq(database.attachments.key, stored.key))

    await database.db.insert(database.businessCustomers).values({
      id: newId('businessCustomer'),
      workspaceId,
      email: clientEmail,
      name: 'Ирина',
      phone: clientPhone,
    }).onConflictDoNothing()

    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [
          { email: ownerEmail, roleIds: ['owner'] as string[], company: '' },
          { email: clientEmail, roleIds: ['client'] as string[], company: '' },
        ],
      },
    }
    await database.db.update(database.apps).set({
      published,
      draft: published,
      publishedAt: new Date(),
    }).where(eq(database.apps.id, installed.appId))

    const base = `http://127.0.0.1:3917/a/${installed.appSlug}`
    writeFileSync('/tmp/flower-account.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      clientCookie: `tableapp_staff=${clientSessionId}`,
      storefrontUrl: `${base}?screen=${storefront!.id}`,
      accountOrdersUrl: `${base}?screen=${accountOrders!.id}`,
      accountDatesUrl: `${base}?screen=${accountDates!.id}`,
      loginUrl: `${base}?login=1`,
      homeUrl: base,
      accountOrdersScreenId: accountOrders!.id,
      accountDatesScreenId: accountDates!.id,
      storefrontScreenId: storefront!.id,
      clientEmail,
      clientPhone,
    }, null, 2))
  })
})
