// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2DataRecord } from '@/lib/builder-v2-data-types'
import { buildTemplate } from '@/lib/templates/build'
import { findTemplate } from '@/lib/templates/catalog'
import { buildFlowerV2App, hydrateFlowerBouquetRows } from '@/lib/templates/flower-v2'
import { FlowerCatalogEditor } from './flower-catalog-editor'
import { PublishedV2Context, type PublishedV2Transport } from './published-context'

vi.mock('../prototype/icons', () => ({ ProtoIcon: () => null }))
vi.mock('./form-preview', () => ({ useBuilderV2FormContext: () => null }))

afterEach(cleanup)

function fixture() {
  const built = buildTemplate({ template: findTemplate('cvety')!, workspaceId: 'wsp_flower' })
  hydrateFlowerBouquetRows(built)
  const app = buildFlowerV2App(built, { id: 'app_flower', workspaceId: 'wsp_flower', name: 'Цветы', slug: 'cvety', email: 'owner@example.invalid' }) as AppV2
  const flower = app.flower!
  const choices = (built.fields.find(field => field.id === flower.itemCatalogCategoryFieldId)?.options as
    { choices?: { id: string; name: string }[] } | undefined)?.choices ?? []
  const rows = built.rows.filter(row => row.tableId === flower.itemsTableId).map(row => {
    const picked = String(row.data[flower.itemCatalogCategoryFieldId!] ?? '')
    return {
      id: row.id,
      tableId: row.tableId,
      values: { ...row.data, [flower.itemStockFieldId]: 5 },
      display: {
        [flower.itemNameFieldId]: String(row.data[flower.itemNameFieldId] ?? ''),
        [flower.itemCatalogCategoryFieldId!]: choices.find(choice => choice.id === picked)?.name ?? '',
      },
    } as BuilderV2DataRecord
  })
  return { app, flower, rows }
}

function transport(rows: BuilderV2DataRecord[], navigate = vi.fn()): PublishedV2Transport {
  return {
    slug: 'cvety',
    revision: 'r1',
    dataVersion: 1,
    readData: async () => ({ ok: true, page: { kind: 'collection', rows, value: null, total: rows.length, next: null } }),
    navigate,
  } as unknown as PublishedV2Transport
}

describe('FlowerCatalogEditor', () => {
  it('lists products with category counts and filters by category', async () => {
    const { app, flower, rows } = fixture()
    const catalogNode = app.nodes.find(node => node.type === 'collection' && node.id && app.screens.find(screen => screen.id === flower.catalogScreenId)?.rootIds.includes(node.id))!
    render(<PublishedV2Context.Provider value={transport(rows)}>
      <FlowerCatalogEditor app={app} screenId={flower.catalogScreenId!} nodeId={catalogNode.id} addAction={<button type="button">Добавить товар</button>} />
    </PublishedV2Context.Provider>)
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0))
    expect(screen.getByRole('button', { name: 'Добавить товар' })).toBeTruthy()
    const all = screen.getByRole('button', { name: /^Все · \d+$/ })
    expect(all.getAttribute('aria-pressed')).toBe('true')
    const flowers = screen.getByRole('button', { name: /^Цветы · \d+$/ })
    fireEvent.click(flowers)
    await waitFor(() => expect(flowers.getAttribute('aria-pressed')).toBe('true'))
    expect(screen.getAllByRole('listitem').length).toBeLessThan(rows.length)
  })

  it('opens the product screen for the clicked row', async () => {
    const { app, flower, rows } = fixture()
    const navigate = vi.fn()
    const catalogNode = app.nodes.find(node => node.type === 'collection' && app.screens.find(screen => screen.id === flower.catalogScreenId)?.rootIds.includes(node.id))!
    render(<PublishedV2Context.Provider value={transport(rows, navigate)}>
      <FlowerCatalogEditor app={app} screenId={flower.catalogScreenId!} nodeId={catalogNode.id} />
    </PublishedV2Context.Provider>)
    await waitFor(() => expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0))
    fireEvent.click(screen.getAllByRole('button', { name: /^Изменить: Роза красная, 60 см$/ })[0]!)
    expect(navigate).toHaveBeenCalledWith(flower.catalogProductScreenId, rows.find(row => row.display[flower.itemNameFieldId] === 'Роза красная, 60 см')!.id)
  })
})
