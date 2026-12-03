// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppV2, AppV2Record } from '@tableapp/schema/app-v2'
import { buildTemplate } from '@/lib/templates/build'
import { findTemplate } from '@/lib/templates/catalog'
import { buildFlowerV2App, hydrateFlowerBouquetRows } from '@/lib/templates/flower-v2'
import {
  FLOWER_STOREFRONT_TODAY,
  flowerCartPositionsWord,
  flowerOrderSlotsForDay,
  flowerStorefrontCategoryMatch,
} from '@/lib/flower-order-shared'
import { FlowerStorefrontShell } from './flower-storefront'

vi.mock('@/app/builder-v2-data-actions', () => ({ readBuilderV2DataAction: vi.fn() }))
vi.mock('../prototype/icons', () => ({ ProtoIcon: () => null }))

afterEach(cleanup)

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  })
})

function fixture() {
  const built = buildTemplate({ template: findTemplate('cvety')!, workspaceId: 'wsp_flower' })
  hydrateFlowerBouquetRows(built)
  const app = buildFlowerV2App(built, {
    id: 'app_flower',
    workspaceId: 'wsp_flower',
    name: 'Цветы',
    slug: 'cvety',
    email: 'owner@example.invalid',
  })
  const flower = app.flower!
  const bouquetsTable = built.tables.find(table => table.name === 'Букеты')!
  const itemsTable = built.tables.find(table => table.id === flower.itemsTableId)!
  const toRecord = (row: (typeof built.rows)[number]): AppV2Record => ({
    id: row.id,
    tableId: row.tableId,
    values: row.data as AppV2Record['values'],
  })
  const rows = built.rows.filter(row => row.tableId === bouquetsTable.id).map(toRecord)
  const choices = (built.fields.find(field => field.id === flower.itemCatalogCategoryFieldId)?.options as
    { choices?: { id: string; name: string }[] } | undefined)?.choices ?? []
  const goodsRows = built.rows.filter(row => row.tableId === itemsTable.id).map(row => {
    const record = toRecord(row)
    const picked = String(record.values[flower.itemCatalogCategoryFieldId!] ?? '')
    return { ...record, display: { [flower.itemCatalogCategoryFieldId!]: choices.find(choice => choice.id === picked)?.name ?? '' } }
  })
  return { app: app as AppV2, flower, rows, goodsRows }
}

describe('flower storefront smoke', () => {
  it('pins demo day and Russian position plurals', () => {
    expect(FLOWER_STOREFRONT_TODAY).toBe('2026-12-03')
    expect(flowerCartPositionsWord(1)).toBe('позиция')
    expect(flowerCartPositionsWord(2)).toBe('позиции')
    expect(flowerCartPositionsWord(5)).toBe('позиций')
    expect(flowerStorefrontCategoryMatch('roses', '11 роз', '11 роз', 2500)).toBe(true)
    expect(flowerStorefrontCategoryMatch('budget', 'Мини', 'тюльпаны', 900)).toBe(true)
    const slots = flowerOrderSlotsForDay(FLOWER_STOREFRONT_TODAY, new Date(`${FLOWER_STOREFRONT_TODAY}T12:00:00`))
    expect(slots.some(entry => entry.slot === '14:00–18:00')).toBe(true)
  })

  it('renders hero, owner category chips, and bouquet cards from template rows', () => {
    const { app, flower, rows, goodsRows } = fixture()
    render(<FlowerStorefrontShell app={app} rows={rows} goodsRows={goodsRows} onCheckout={vi.fn()} />)
    const shopName = flower.shopName || 'Цветочный магазин'
    // Client header + hero both surface the brand intentionally.
    expect(screen.getAllByText(shopName).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('button', { name: shopName })).toBeTruthy()
    expect(screen.getByText(/Доставим (сегодня к \d{2}:\d{2}, если закажете до \d{2}:\d{2}|завтра с \d{2}:\d{2})/)).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Все' })).toBeTruthy()
    for (const name of ['Букеты', 'Цветы', 'Свечи']) {
      expect(screen.getByRole('tab', { name })).toBeTruthy()
    }
    expect(screen.queryByRole('tab', { name: 'Розы' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Розы' })).toBeNull()
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
  })

  it('keeps bouquet sub-filters inside Букеты only', () => {
    const { app, rows, goodsRows } = fixture()
    render(<FlowerStorefrontShell app={app} rows={rows} goodsRows={goodsRows} onCheckout={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Букеты' }))
    const budget = screen.getByRole('button', { name: 'Недорого' })
    expect(screen.getByRole('button', { name: 'Розы' })).toBeTruthy()
    fireEvent.click(budget)
    expect(budget.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Свечи' }))
    expect(screen.queryByRole('button', { name: 'Недорого' })).toBeNull()
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
  })

  it('shows goods, adds them as goods lines, and offers upsell in a bouquet detail', () => {
    const { app, rows, goodsRows } = fixture()
    window.sessionStorage.clear()
    render(<FlowerStorefrontShell app={app} rows={rows} goodsRows={goodsRows} onCheckout={vi.fn()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Свечи' }))
    const candle = screen.getAllByRole('article')[0]!
    fireEvent.click(candle.querySelector('button[aria-label]') as HTMLElement)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.queryByText('Добавить к букету', { selector: 'h3' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Закрыть' }))

    fireEvent.click(screen.getByRole('tab', { name: 'Букеты' }))
    const bouquet = screen.getAllByRole('article')[0]!
    fireEvent.click(bouquet.querySelector('button[aria-label]') as HTMLElement)
    expect(screen.getByText('Добавить к букету', { selector: 'h3' })).toBeTruthy()
    const [firstUpsell] = screen.getAllByRole('button', { name: /^Добавить к букету:/ })
    fireEvent.click(firstUpsell!)
    const stored = JSON.parse(window.sessionStorage.getItem(`tableapp-flower-basket:${app.id}`) ?? '{}')
    expect(stored.items).toHaveLength(1)
    expect(stored.items[0].kind).toBe('goods')
  })
})
