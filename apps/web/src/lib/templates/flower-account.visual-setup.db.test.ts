import { existsSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { newId } from '@tableapp/schema'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { addCalendarDays } from '../flower-reports-shared'
import { FLOWER_TODAY_DAY } from '../flower-today-shared'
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
const clientEmail = 'alexey@example.ru'
const emptyClientEmail = 'empty-flower-account@example.invalid'
/** Demo client «Алексей» from cvety seed. */
const clientPhone = '+7 900 333-44-55'
const clientName = 'Алексей'
const emptyClientPhone = '+7 900 999-00-11'
const ownerSessionId = 'ses_floweraccount_owner'
const clientSessionId = 'ses_floweraccount_client'
const emptyClientSessionId = 'ses_floweraccount_empty'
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
    for (const email of [ownerEmail, clientEmail, emptyClientEmail, 'client-flower-account@example.invalid']) {
      await database.db.delete(database.staffSessions).where(eq(database.staffSessions.email, email))
    }
    for (const sessionId of [ownerSessionId, clientSessionId, emptyClientSessionId]) {
      await database.db.delete(database.staffSessions).where(eq(database.staffSessions.id, sessionId))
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
      { id: emptyClientSessionId, email: emptyClientEmail, expiresAt: new Date(Date.now() + SESSION_TTL_MS) },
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
    expect(flower.accountProfileScreenId).toBeTruthy()

    const accountOrders = read.app.screens.find(screen => screen.id === flower.accountOrdersScreenId)
    const accountDates = read.app.screens.find(screen => screen.id === flower.accountDatesScreenId)
    const accountProfile = read.app.screens.find(screen => screen.id === flower.accountProfileScreenId)
    const storefront = read.app.screens.find(screen => screen.id === flower.storefrontScreenId)
    expect(accountOrders?.menuLabel).toBe('Мои заказы')
    expect(accountDates?.menuLabel).toBe('Памятные даты')
    expect(accountProfile?.menuLabel).toBe('Профиль')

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
    // Reassign several demo orders to Алексей so the cabinet shows a real list.
    const pool = orderRows.slice(0, 6)
    expect(pool.length).toBeGreaterThanOrEqual(3)
    // 1–2 active orders today; the rest are past history across recent weeks.
    const dayOffsets = [0, 0, -4, -11, -18, -25]
    const statusCycle = [
      flower.orderStatusCollecting || 'Собирается',
      flower.orderStatusInDelivery || 'В доставке',
      flower.orderStatusDone || flower.orderStatusDelivered || 'Выполнен',
      flower.orderStatusDone || flower.orderStatusDelivered || 'Выполнен',
      flower.orderStatusDone || flower.orderStatusDelivered || 'Выполнен',
      flower.orderStatusDone || flower.orderStatusDelivered || 'Выполнен',
    ]
    const slotCycle = ['10:00–12:00', '14:00–16:00', '12:00–14:00', '16:00–18:00', '10:00–12:00', '18:00–20:00']
    for (const [index, row] of pool.entries()) {
      const data = row.data as Record<string, unknown>
      const withPhoto = index < 2
      const day = addCalendarDays(FLOWER_TODAY_DAY, dayOffsets[index] ?? -7)
      await database.db.update(database.rows).set({
        data: {
          ...data,
          [flower.orderClientNameFieldId!]: clientName,
          [flower.orderClientPhoneFieldId!]: clientPhone,
          [flower.orderStatusFieldId!]: statusCycle[index] || statusCycle[0],
          [flower.orderDateFieldId!]: day,
          ...(flower.orderSlotFieldId ? { [flower.orderSlotFieldId]: slotCycle[index] || slotCycle[0] } : {}),
          ...(withPhoto ? {
            [flower.orderPhotoFieldId!]: photoCell,
            [flower.orderPhotoTokenFieldId!]: index === 0 ? 'demo_account_photo_sent' : 'demo_account_photo_confirmed',
            [flower.orderPhotoStatusFieldId!]: index === 0
              ? (flower.orderPhotoStatusSent || 'Фото отправлено')
              : (flower.orderPhotoStatusConfirmed || 'Клиент одобрил'),
            [flower.orderPhotoCommentFieldId!]: '',
          } : {}),
        },
      }).where(eq(database.rows.id, row.id))
    }
    const collecting = pool[0]!

    await database.db.update(database.attachments).set({
      referenced: true,
      tableId: flower.ordersTableId!,
      rowId: collecting.id,
      fieldId: flower.orderPhotoFieldId!,
    }).where(eq(database.attachments.key, stored.key))

    // Enrich Алексей CRM card for dates + recipients shots.
    const clientRows = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.clientsTableId!),
      isNull(database.rows.deletedAt),
    ))
    const alexey = clientRows.find(row => {
      const data = row.data as Record<string, unknown>
      const phone = String(data[flower.clientPhoneFieldId!] ?? '')
      return phone.includes('900 333-44-55') || phone.includes('9003334455')
    })
    expect(alexey).toBeTruthy()
    if (alexey) {
      await database.db.update(database.rows).set({
        data: {
          ...(alexey.data as Record<string, unknown>),
          [flower.clientNameFieldId!]: clientName,
          [flower.clientDatesFieldId!]: JSON.stringify([
            { id: 'md_c2a', title: 'Годовщина свадьбы', day: 5, month: 12, year: 2018, forWhom: 'жена' },
            { id: 'md_c2b', title: 'День рождения мамы', day: 6, month: 12, year: null, forWhom: 'мама' },
          ]),
          [flower.clientRecipientsFieldId!]: JSON.stringify([
            { id: 'rc_c2a', name: 'Мама', phone: '+7 900 000-11-22', address: 'Москва, ул. Садовая, 3' },
            { id: 'rc_c2b', name: 'Жена', phone: '+7 900 000-22-33', address: 'Москва, ул. Цветочная, 8' },
          ]),
          [flower.clientRemindersFieldId!]: JSON.stringify({
            'remind:md_c2a': true,
            'remind:md_c2b': true,
          }),
        },
      }).where(eq(database.rows.id, alexey.id))
    }

    await database.db.insert(database.businessCustomers).values([
      {
        id: newId('businessCustomer'),
        workspaceId,
        email: clientEmail,
        name: clientName,
        phone: clientPhone,
      },
      {
        id: newId('businessCustomer'),
        workspaceId,
        email: emptyClientEmail,
        name: 'Гость',
        phone: emptyClientPhone,
      },
    ]).onConflictDoNothing()

    const published = {
      ...read.app,
      authentication: {
        ...read.app.authentication,
        members: [
          { email: ownerEmail, roleIds: ['owner'] as string[], company: '' },
          { email: clientEmail, roleIds: ['client'] as string[], company: '' },
          { email: emptyClientEmail, roleIds: ['client'] as string[], company: '' },
        ],
      },
    }
    await database.db.update(database.apps).set({
      published,
      draft: published,
      publishedAt: new Date(),
    }).where(eq(database.apps.id, installed.appId))

    // Ensure actor.name shows «Алексей» (not truncated email).
    await database.db.insert(database.appUsers).values([
      {
        id: newId('appUser'),
        appId: installed.appId,
        email: clientEmail,
        name: clientName,
      },
      {
        id: newId('appUser'),
        appId: installed.appId,
        email: emptyClientEmail,
        name: 'Гость',
      },
    ]).onConflictDoNothing()

    // Empty-orders client CRM row (phone with no orders).
    await database.db.insert(database.rows).values({
      id: newId('row'),
      tableId: flower.clientsTableId!,
      position: 'z9',
      sample: false,
      data: {
        [flower.clientNameFieldId!]: 'Гость',
        [flower.clientPhoneFieldId!]: emptyClientPhone,
        [flower.clientNoteFieldId!]: '',
        [flower.clientDatesFieldId!]: '[]',
        [flower.clientRecipientsFieldId!]: '[]',
        [flower.clientRemindersFieldId!]: '{}',
      },
      version: 1,
    })

    const base = `http://127.0.0.1:3917/a/${installed.appSlug}`
    writeFileSync('/tmp/flower-account.json', JSON.stringify({
      appId: installed.appId,
      slug: installed.appSlug,
      ownerCookie: `tableapp_staff=${ownerSessionId}`,
      clientCookie: `tableapp_staff=${clientSessionId}`,
      emptyClientCookie: `tableapp_staff=${emptyClientSessionId}`,
      storefrontUrl: `${base}?screen=${storefront!.id}`,
      accountOrdersUrl: `${base}?screen=${accountOrders!.id}`,
      accountDatesUrl: `${base}?screen=${accountDates!.id}`,
      accountProfileUrl: `${base}?screen=${accountProfile!.id}`,
      loginUrl: `${base}?login=1`,
      homeUrl: base,
      accountOrdersScreenId: accountOrders!.id,
      accountDatesScreenId: accountDates!.id,
      accountProfileScreenId: accountProfile!.id,
      storefrontScreenId: storefront!.id,
      clientEmail,
      clientPhone,
      clientName,
      emptyClientEmail,
      emptyClientPhone,
    }, null, 2))
  })
})
