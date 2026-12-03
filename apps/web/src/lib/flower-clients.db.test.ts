import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import type { AppV2, AppV2Actor } from '@tableapp/schema/app-v2'
import { findFlowerClientByPhone, repeatFlowerOrder, upsertFlowerClient } from './flower-clients'
import { flowerNormalizePhone } from './flower-clients-shared'
import { writeRows } from './row-mutations'

describe.skipIf(!process.env.DATABASE_URL || !existsSync('/tmp/flower-pr7.json'))('flower clients DB', () => {
  it('deduplicates clients by phone on upsert', async () => {
    const fixture = JSON.parse(readFileSync('/tmp/flower-pr7.json', 'utf8')) as { appId: string; slug: string }
    const database = await import('@tableapp/db')
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, fixture.appId))
    const read = readAppDefinition(record!.published ?? record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const app = read.app as AppV2
    const actor: AppV2Actor = {
      authenticated: true,
      id: 'usr_flowerpr7visual',
      email: 'owner-flower-pr7@example.invalid',
      name: 'Анна',
      company: null,
      roleIds: ['owner'],
    }
    const phone = '+7 (900) 111-22-33'
    const first = await writeRows(app.workspaceId, write => upsertFlowerClient(write, app, actor, {
      name: 'Ирина',
      phone,
      memorable: { id: 'md_test', title: 'Тест', day: 6, month: 12, year: null, forWhom: '' },
    }))
    const second = await writeRows(app.workspaceId, write => upsertFlowerClient(write, app, actor, {
      name: 'Мария',
      phone: '89001112233',
    }))
    expect(first?.id).toBeTruthy()
    expect(second?.id).toBe(first?.id)
    expect(second?.created).toBe(false)

    await writeRows(app.workspaceId, async write => {
      const found = await findFlowerClientByPhone(write, app, phone)
      expect(flowerNormalizePhone(String((found?.data as Record<string, unknown>)[app.flower!.clientPhoneFieldId!] ?? ''))).toBe('9001112233')
    })
  })

  it('repeats an order as Новый without date/slot', async () => {
    const fixture = JSON.parse(readFileSync('/tmp/flower-pr7.json', 'utf8')) as { appId: string }
    const database = await import('@tableapp/db')
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, fixture.appId))
    const read = readAppDefinition(record!.published ?? record!.draft)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const app = read.app as AppV2
    const actor: AppV2Actor = {
      authenticated: true,
      id: 'usr_flowerpr7visual',
      email: 'owner-flower-pr7@example.invalid',
      name: 'Анна',
      company: null,
      roleIds: ['owner'],
    }
    const flower = app.flower!
    const orders = await database.db.select().from(rows).where(and(eq(rows.tableId, flower.ordersTableId!), isNull(rows.deletedAt)))
    const source = orders[0]
    expect(source).toBeTruthy()
    const created = await writeRows(app.workspaceId, write => repeatFlowerOrder(write, app, actor, source!.id))
    const [row] = await database.db.select().from(rows).where(eq(rows.id, created.id))
    const data = row!.data as Record<string, unknown>
    expect(data[flower.orderStatusFieldId!]).toBe(flower.orderStatusNew)
    expect(String(data[flower.orderCompositionFieldId!] ?? '')).toBe(String((source!.data as Record<string, unknown>)[flower.orderCompositionFieldId!] ?? ''))
    expect(String(data[flower.orderClientPhoneFieldId!] ?? '')).toBe(String((source!.data as Record<string, unknown>)[flower.orderClientPhoneFieldId!] ?? ''))
  })
})
