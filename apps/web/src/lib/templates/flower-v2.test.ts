import { describe, expect, it } from 'vitest'
import type { FieldType } from '@tableapp/schema'
import { validateAppV2, type AppV2Catalog } from '@tableapp/schema/app-v2'
import { validateAppV2Definition } from '@tableapp/schema/app-definition'
import { buildTemplate } from './build'
import { findTemplate } from './catalog'
import { builderV2SaveFormAction } from '../builder-v2-form-action'
import { buildFlowerV2App, isFlowerTemplate } from './flower-v2'
import { isInventoryTemplate } from './inventory-v2'

const workspaceId = 'wsp_flower'

function installed() {
  const built = buildTemplate({ template: findTemplate('cvety')!, workspaceId })
  const app = buildFlowerV2App(built, {
    id: 'app_flower',
    workspaceId,
    name: built.appName,
    slug: 'cvety',
    email: 'owner@example.invalid',
  })
  const catalog: AppV2Catalog = {
    workspaceId,
    tables: new Map(built.tables.map(table => [table.id, { workspaceId }])),
    fields: new Map(built.fields.map(field => [field.id, {
      tableId: field.tableId,
      type: field.type as FieldType,
      ...(field.type === 'relation' && typeof (field.options as { tableId?: unknown }).tableId === 'string'
        ? { relationTableId: (field.options as { tableId: string }).tableId }
        : {}),
    }])),
    views: new Map(built.views.map(view => [view.id, { tableId: view.tableId }])),
  }
  return { built, app, catalog }
}

describe('flower template v2 installation', () => {
  it('builds a publishable flower warehouse without inventory bindings', () => {
    expect(isFlowerTemplate('cvety')).toBe(true)
    expect(isFlowerTemplate('sklad')).toBe(false)
    expect(isInventoryTemplate('cvety')).toBe(false)

    const { app, catalog, built } = installed()
    expect(validateAppV2(app, catalog)).toEqual([])
    expect(validateAppV2(app, catalog, { mode: 'publish' })).toEqual([])
    expect(validateAppV2Definition(app, catalog, { mode: 'publish' })).toEqual({ ok: true, app })

    expect(app.formatVersion).toBe(2)
    expect(app.inventory).toBeUndefined()
    expect(app.appearance?.mark).toBe('flowers')
    expect(app.roles.map(role => role.id)).toEqual(['owner', 'staff'])
    expect(app.authentication).toMatchObject({ mode: 'invite_only', defaultRoleId: null })

    const sklad = app.screens.find(screen => screen.name === 'Склад цветка')
    const priemka = app.screens.find(screen => screen.name === 'Приёмка')
    expect(sklad).toBeTruthy()
    expect(priemka).toBeTruthy()
    expect(app.homeScreenId).toBe(sklad!.id)
    expect(sklad!.navigation).toBe(true)
    expect(priemka!.navigation).toBe(true)

    const primary = app.nodes.find(node => node.type === 'button' && node.label === 'Приёмка')
    expect(primary).toMatchObject({ variant: 'primary' })
    expect(sklad!.rootIds).toContain(primary!.id)

    const collection = app.nodes.find(node => node.type === 'collection' && node.name === 'Номенклатура')
    expect(collection).toMatchObject({
      type: 'collection',
      layout: 'list',
      statusFieldId: expect.any(String),
      subtitleFieldId: expect.any(String),
      cardDetailFieldId: expect.any(String),
      itemIds: [],
    })
    const freshness = built.fields.find(field => field.tableId === built.tables.find(t => t.name === 'Номенклатура')!.id && field.name === 'Свежесть')
    const line = built.fields.find(field => field.tableId === built.tables.find(t => t.name === 'Номенклатура')!.id && field.name === 'Строка списка')
    expect(collection).toMatchObject({ subtitleFieldId: freshness!.id, cardDetailFieldId: line!.id, statusFieldId: freshness!.id })

    const form = app.nodes.find(node => node.type === 'form' && node.name === 'Приёмка партии')
    expect(form).toMatchObject({ type: 'form', mode: 'create', submitLabel: 'Сохранить приёмку' })
    expect(priemka!.rootIds).toContain(form!.id)
    expect(form && form.type === 'form' ? builderV2SaveFormAction(app, form) : null).toBeTruthy()
    const supplierInput = app.nodes.find(node => node.type === 'input' && node.label === 'Поставщик')
    expect(supplierInput).toMatchObject({ type: 'input', required: false })
    const dateInput = app.nodes.find(node => node.type === 'input' && node.label === 'Дата приёмки')
    expect(dateInput).toMatchObject({ type: 'input', required: true, initialValue: { kind: 'literal', value: '2026-11-24' } })

    const save = app.workflows.find(flow => flow.id === (form && form.type === 'form' ? form.events.submit : null))
    expect(save?.steps.some(step => step.type === 'create_row' && step.tableId === built.tables.find(t => t.name === 'Партии')!.id)).toBe(true)
    expect(save?.steps.some(step => step.type === 'update_row' && step.tableId === built.tables.find(t => t.name === 'Партии')!.id)).toBe(true)
    expect(save?.steps.some(step => step.type === 'create_row' && step.tableId === built.tables.find(t => t.name === 'Движения')!.id)).toBe(true)

    expect(built.tables.map(table => table.name)).toEqual(['Номенклатура', 'Партии', 'Движения'])
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Номенклатура')!.id).length).toBe(6)
    expect(built.rows.filter(row => row.tableId === built.tables.find(t => t.name === 'Партии')!.id).length).toBe(7)
  })
})
