import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { and, eq, isNull } from 'drizzle-orm'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { beforeAll, describe, expect, it } from 'vitest'
import { createFlowerSale } from './flower-sale'
import { openFlowerBatchesForItem } from './flower-fifo'
import { writeRows } from './row-mutations'

const envCandidates = [
  resolve(import.meta.dirname, '../../.env'),
  resolve(import.meta.dirname, '../../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}

describe.skipIf(!process.env.DATABASE_URL || !existsSync('/tmp/flower-pr4.json'))('createFlowerSale', () => {
  let database: typeof import('@tableapp/db')

  beforeAll(async () => {
    database = await import('@tableapp/db')
  })

  it('sells a custom bouquet and writes FIFO movements', async () => {
    const fixture = JSON.parse(readFileSync('/tmp/flower-pr4.json', 'utf8'))
    const [record] = await database.db.select().from(database.apps).where(eq(database.apps.id, fixture.appId))
    expect(record).toBeTruthy()
    const read = readAppDefinition(record!.published)
    if (!read.ok || read.formatVersion !== 2) throw new Error('bad app')
    const app = read.app
    const flower = app.flower!
    expect(flower.salesTableId).toBeTruthy()
    expect(flower.typeSale).toBeTruthy()

    const items = await database.db.select().from(database.rows).where(and(
      eq(database.rows.tableId, flower.itemsTableId),
      isNull(database.rows.deletedAt),
    ))
    const rose = items.find(row => String((row.data as Record<string, unknown>)[flower.itemNameFieldId]).includes('Роза'))
    expect(rose).toBeTruthy()

    const remainingBefore = await writeRows(app.workspaceId, async write => {
      const batches = await openFlowerBatchesForItem(write, flower, rose!.id)
      return batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[flower.batchRemainingFieldId] || 0), 0)
    })
    expect(remainingBefore).toBeGreaterThan(1)

    const actor = {
      authenticated: true as const,
      id: 'usr_flowerpr4visual',
      email: 'owner-flower-pr4@example.invalid',
      name: 'Анна Цветкова',
      company: '',
      roleIds: ['owner'],
    }

    const composition = JSON.stringify({ lines: [{ itemId: rose!.id, name: 'Роза красная, 60 см', qty: 2 }] })
    const saved = await writeRows(app.workspaceId, write => createFlowerSale(write, app, actor, {
      [flower.saleNameFieldId!]: 'Свой букет',
      [flower.saleCompositionFieldId!]: composition,
      [flower.saleMarkupFieldId!]: 100,
      [flower.saleManualPriceFieldId!]: false,
      [flower.salePriceFieldId!]: null,
      [flower.salePaymentFieldId!]: flower.paymentCash!,
      [flower.saleDateFieldId!]: '2026-12-03',
    }))
    expect(saved.price).toBeGreaterThan(0)

    const remainingAfter = await writeRows(app.workspaceId, async write => {
      const batches = await openFlowerBatchesForItem(write, flower, rose!.id)
      return batches.reduce((sum, row) => sum + Number((row.data as Record<string, unknown>)[flower.batchRemainingFieldId] || 0), 0)
    })
    expect(remainingAfter).toBe(remainingBefore - 2)
  })
})
