import { describe, expect, it } from 'vitest'
import { fieldTimeZone, type Field } from '@tableapp/schema'
import type { AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from './builder-v2'
import { templateExample } from './templates/presentation'
import { buildFlowerV2App, hydrateFlowerBouquetRows } from './templates/flower-v2'
import { buildFlowerTodayPayload } from './flower-today-payload'
import { flowerTodayDay, flowerTodayNow } from './flower-today-shared'

function flowerDemoModel() {
  const example = templateExample('cvety', flowerTodayNow())
  hydrateFlowerBouquetRows(example.built)
  const app = buildFlowerV2App(example.built, {
    id: example.app.id,
    workspaceId: example.app.workspaceId,
    name: 'Цветочный магазин',
    slug: 'cvety-demo',
    email: 'owner@cvety-demo.ru',
  })
  const tables: BuilderV2Table[] = example.built.tables.map(table => ({
    ...table,
    views: [],
    primaryFieldId: table.primaryFieldId,
    fields: example.built.fields.filter(field => field.tableId === table.id).map(field => ({
      id: field.id,
      name: field.name,
      type: field.type as Field['type'],
      ...(['date', 'datetime'].includes(field.type) ? { timeZone: fieldTimeZone(field as unknown as Field) } : {}),
      ...(field.type === 'relation' ? { relationTableId: String((field.options as { tableId?: string }).tableId ?? '') } : {}),
      ...(field.options.choices ? { choices: field.options.choices as { id: string; name: string; color?: string }[] } : {}),
    })),
  }))
  const rows = example.built.rows.map(row => ({ id: row.id, tableId: row.tableId, values: { ...row.data } }) as AppV2Record)
  return { app, tables, rows }
}

describe('buildFlowerTodayPayload (gallery demo)', () => {
  it('shows non-empty today KPIs relative to the live clock', () => {
    const model = flowerDemoModel()
    const today = flowerTodayDay()
    const payload = buildFlowerTodayPayload({
      app: model.app,
      tables: model.tables,
      rows: model.rows,
      now: flowerTodayNow(),
    })
    expect(payload.revenue).toBeGreaterThan(0)
    expect(payload.orderCount).toBeGreaterThan(0)
    expect(payload.inProgress).toBeGreaterThan(0)
    expect(payload.assembleSoon.length).toBeGreaterThan(0)
    expect(payload.slots.length).toBeGreaterThan(0)
    expect(payload.soonSell.length).toBeGreaterThan(0)
    expect(payload.orders.some(order => order.date === today)).toBe(true)
  })
})
