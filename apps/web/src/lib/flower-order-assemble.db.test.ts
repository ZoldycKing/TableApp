import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it } from 'vitest'
import {
  assembleFlowerOrderStock,
  parseFlowerStockTake,
  returnFlowerOrderStock,
  updateFlowerOrderStatus,
} from './flower-order-assemble'
import { openFlowerBatchesForItem } from './flower-fifo'
import { writeRows } from './row-mutations'

const envCandidates = [
  resolve(import.meta.dirname, '../../.env'),
  resolve(import.meta.dirname, '../../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}

describe.skipIf(!process.env.DATABASE_URL || !existsSync('/tmp/flower-pr6.json'))('flower order assemble FIFO', () => {
  let database: typeof import('@tableapp/db')

  beforeAll(async () => {
    database = await import('@tableapp/db')
  })

  it('writes off idempotently and returns stock on cancel', async () => {
    const fixture = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, fixture.appId))
    expect(record).toBeTruthy()
    const read = readAppDefinition(record!.published)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const app = read.app
    const flower = app.flower!
    expect(flower.orderStockTakeFieldId).toBeTruthy()
    expect(flower.typeSale).toBeTruthy()

    const orders = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.ordersTableId!),
      isNull(database.rows.deletedAt),
    ))
    const order = orders.find(row => String((row.data as Record<string, unknown>)[flower.orderNumberFieldId!]) === 'З-1000')
    expect(order).toBeTruthy()

    const cart = String((order!.data as Record<string, unknown>)[flower.orderCartFieldId!] ?? '')
    expect(cart).toContain('productId')

    const actor = {
      authenticated: true as const,
      id: 'usr_flowerpr6visual',
      email: 'owner-flower-pr6@example.invalid',
      name: 'Анна Цветкова',
      company: '',
      roleIds: ['owner'],
    }

    const rose = (await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.itemsTableId),
      isNull(database.rows.deletedAt),
    ))).find(row => String((row.data as Record<string, unknown>)[flower.itemNameFieldId]).includes('Роза красная, 60'))
    expect(rose).toBeTruthy()

    const remainingBefore = await writeRows(app.workspaceId, async write => {
      const batches = await openFlowerBatchesForItem(write, flower, rose!.id)
      return batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[flower.batchRemainingFieldId] || 0), 0)
    })

    const first = await writeRows(app.workspaceId, write => assembleFlowerOrderStock(write, app, actor, {
      orderId: order!.id,
      now: new Date('2026-12-03T10:40:00'),
    }))
    expect(first.ok).toBe(true)
    expect(first.already).toBe(false)

    const second = await writeRows(app.workspaceId, write => assembleFlowerOrderStock(write, app, actor, {
      orderId: order!.id,
      now: new Date('2026-12-03T10:41:00'),
    }))
    expect(second.ok).toBe(true)
    expect(second.already).toBe(true)

    const remainingAfter = await writeRows(app.workspaceId, async write => {
      const batches = await openFlowerBatchesForItem(write, flower, rose!.id)
      return batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[flower.batchRemainingFieldId] || 0), 0)
    })
    expect(remainingAfter).toBeLessThan(remainingBefore)

    const [locked] = await database.db.select().from(database.rows).where(eq(database.rows.id, order!.id))
    expect(parseFlowerStockTake((locked!.data as Record<string, unknown>)[flower.orderStockTakeFieldId!])).toBeTruthy()

    await writeRows(app.workspaceId, write => returnFlowerOrderStock(write, app, actor, {
      orderId: order!.id,
      now: new Date('2026-12-03T10:42:00'),
    }))

    const remainingRestored = await writeRows(app.workspaceId, async write => {
      const batches = await openFlowerBatchesForItem(write, flower, rose!.id)
      return batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[flower.batchRemainingFieldId] || 0), 0)
    })
    expect(remainingRestored).toBe(remainingBefore)

    const again = await writeRows(app.workspaceId, write => returnFlowerOrderStock(write, app, actor, {
      orderId: order!.id,
      now: new Date('2026-12-03T10:43:00'),
    }))
    expect(again.already).toBe(true)
  })

  it('surfaces shortages and allows force shortfall', async () => {
    const fixture = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, fixture.appId))
    const read = readAppDefinition(record!.published)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const app = read.app
    const flower = app.flower!
    const orders = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.ordersTableId!),
      isNull(database.rows.deletedAt),
    ))
    const short = orders.find(row => String((row.data as Record<string, unknown>)[flower.orderNumberFieldId!]) === 'З-1002')
    expect(short).toBeTruthy()

    const actor = {
      authenticated: true as const,
      id: 'usr_flowerpr6visual',
      email: 'owner-flower-pr6@example.invalid',
      name: 'Анна Цветкова',
      company: '',
      roleIds: ['owner'],
    }

    const blocked = await writeRows(app.workspaceId, write => updateFlowerOrderStatus(write, app, actor, {
      orderId: short!.id,
      next: 'collecting',
      now: new Date('2026-12-03T10:40:00'),
    }))
    expect(blocked.ok).toBe(false)
    expect(blocked.shortages.length).toBeGreaterThan(0)

    const forced = await writeRows(app.workspaceId, write => updateFlowerOrderStatus(write, app, actor, {
      orderId: short!.id,
      next: 'collecting',
      forceShortfall: true,
      now: new Date('2026-12-03T10:40:00'),
    }))
    expect(forced.ok).toBe(true)

    const [locked] = await database.db.select().from(database.rows).where(eq(database.rows.id, short!.id))
    const take = parseFlowerStockTake((locked!.data as Record<string, unknown>)[flower.orderStockTakeFieldId!])
    expect(take?.shortfall).toBe(true)
  })
})
