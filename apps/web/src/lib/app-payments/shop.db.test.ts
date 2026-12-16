import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { eq, inArray } from 'drizzle-orm'
import { newId } from '@tableapp/schema'

const env = resolve(import.meta.dirname, '../../../../.env')
if (!process.env.DATABASE_URL && existsSync(env)) process.loadEnvFile(env)

vi.stubEnv('PAYMENTS_ENABLED', '1')
vi.stubEnv('APP_PAYMENTS_PROVIDER', 'mock')
vi.stubEnv('AI_SECRETS_KEY', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef')
vi.stubEnv('SITE_URL', 'https://example.test')
vi.stubEnv('NODE_ENV', 'test')

describe.skipIf(!process.env.DATABASE_URL)('app payment shop', () => {
  let data: typeof import('@tableapp/db')
  let shop: typeof import('./shop')
  let create: typeof import('./create')
  let settle: typeof import('./settle')
  let statusField: typeof import('./status-field')
  let provider: typeof import('./provider')
  const userId = newId('user')
  const workspaceId = newId('workspace')
  const appId = newId('app')
  const tableId = newId('table')
  const rowId = newId('row')
  const fieldTitle = newId('field')

  beforeAll(async () => {
    data = await import('@tableapp/db')
    shop = await import('./shop')
    create = await import('./create')
    settle = await import('./settle')
    statusField = await import('./status-field')
    provider = await import('./provider')

    await data.db.insert(data.users).values({ id: userId, email: `${userId}@example.invalid`, name: 'Pay' })
    await data.db.insert(data.workspaces).values({
      id: workspaceId,
      ownerId: userId,
      name: 'Pay ws',
      slug: workspaceId,
      plan: 'business',
    })
    await data.db.insert(data.workspaceMembers).values({ workspaceId, userId, role: 'owner' })
    await data.db.insert(data.apps).values({
      id: appId,
      workspaceId,
      name: 'Оплата тест',
      slug: `pay-${appId.slice(-8)}`,
      draft: {},
      published: null,
    })
    await data.db.insert(data.tables).values({
      id: tableId,
      workspaceId,
      name: 'Заказы',
      position: 'a1',
      primaryFieldId: fieldTitle,
    })
    await data.db.insert(data.fields).values({
      id: fieldTitle,
      tableId,
      name: 'Название',
      type: 'text',
      position: 'a1',
    })
    await statusField.ensurePaymentStatusField(tableId)
    await data.db.insert(data.rows).values({
      id: rowId,
      tableId,
      position: 'a0001',
      data: { [fieldTitle]: 'Заказ 1' },
      createdBy: userId,
      updatedBy: userId,
    })
  })

  afterAll(async () => {
    if (!data) return
    await data.db.delete(data.workspaces).where(eq(data.workspaces.id, workspaceId))
    await data.db.delete(data.users).where(inArray(data.users.id, [userId]))
    await data.sql.end()
  })

  it('подключает магазин, создаёт платёж, settle пишет статус и событие', async () => {
    const saved = await shop.saveAppPaymentShop(appId, workspaceId, {
      shopId: 'shop_test_1234',
      secretKey: 'test_secret_key_ok',
      fiscalEnabled: true,
    })
    expect(saved.ok).toBe(true)
    if (!saved.ok) return
    expect(saved.shop.connected).toBe(true)
    expect(saved.shop.shopId).toBe('shop_test_1234')
    expect(saved.shop.secretSaved).toBe(true)
    expect(saved.shop.keyMode).toBe('test')
    expect(saved.shop.webhookUrl).toContain('/api/app-payments/yookassa')

    const started = await create.startAppPayment(workspaceId, userId, {
      appId,
      tableId,
      rowId,
      amountKopecks: 150_000,
      mode: 'full',
      description: 'Заказ 1',
      customerEmail: 'buyer@example.invalid',
    })
    expect(started.ok).toBe(true)
    if (!started.ok) return
    expect(started.chargeKopecks).toBe(150_000)
    expect(started.confirmationUrl).toContain('/dev/app-pay/')

    expect(provider.mockSucceedAppPayment(started.paymentId)).toBeTruthy()
    const settled = await settle.settleAppPayment({ paymentId: started.paymentId })
    expect(settled).toEqual({ ok: true, action: 'succeed' })

    const [payment] = await data.db.select().from(data.appPayments).where(eq(data.appPayments.id, started.paymentId))
    expect(payment?.status).toBe('succeeded')
    expect(payment?.receiptSent).toBe(true)

    const events = await data.db.select().from(data.domainEvents).where(eq(data.domainEvents.workspaceId, workspaceId))
    expect(events.some(item => item.type === 'app_payment.succeeded')).toBe(true)

    const [row] = await data.db.select().from(data.rows).where(eq(data.rows.id, rowId))
    const payField = (await data.db.select().from(data.fields).where(eq(data.fields.tableId, tableId)))
      .find(item => item.name === 'Оплата')
    expect(payField).toBeTruthy()
    expect((row?.data as Record<string, unknown>)[payField!.id]).toBe('sel_pay_paid')
  }, 60_000)
})
