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
  const rows: AppV2Record[] = built.rows
    .filter(row => row.tableId === bouquetsTable.id)
    .map(row => ({ id: row.id, tableId: row.tableId, values: row.data as AppV2Record['values'] }))
  return { app: app as AppV2, flower, rows }
}

describe('flower storefront smoke', () => {
  it('pins demo day and Russian bouquet plurals', () => {
    expect(FLOWER_STOREFRONT_TODAY).toBe('2026-12-03')
    expect(flowerCartPositionsWord(1)).toBe('букет')
    expect(flowerCartPositionsWord(2)).toBe('букета')
    expect(flowerCartPositionsWord(5)).toBe('букетов')
    expect(flowerStorefrontCategoryMatch('roses', '11 роз', '11 роз', 2500)).toBe(true)
    expect(flowerStorefrontCategoryMatch('budget', 'Мини', 'тюльпаны', 900)).toBe(true)
    const slots = flowerOrderSlotsForDay(FLOWER_STOREFRONT_TODAY, new Date(`${FLOWER_STOREFRONT_TODAY}T12:00:00`))
    expect(slots.some(entry => entry.slot === '14–16')).toBe(true)
  })

  it('renders hero, category chips, and bouquet cards from template rows', () => {
    const { app, flower, rows } = fixture()
    render(<FlowerStorefrontShell app={app} rows={rows} onCheckout={vi.fn()} />)
    const shopName = flower.shopName || 'Цветочный магазин'
    // Client header + hero both surface the brand intentionally.
    expect(screen.getAllByText(shopName).length).toBeGreaterThanOrEqual(2)
    expect(screen.getByRole('button', { name: shopName })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Все' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Розы' })).toBeTruthy()
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('tab', { name: 'Недорого' }))
    // Filter may empty the grid depending on seeded prices — chips still switch.
    expect(screen.getByRole('tab', { name: 'Недорого' }).getAttribute('aria-selected')).toBe('true')
  })
})
