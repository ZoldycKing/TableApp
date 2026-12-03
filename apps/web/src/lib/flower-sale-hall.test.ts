import { describe, expect, it } from 'vitest'
import { FLOWER_CATALOG_BUILTIN } from './flower-catalog-shared'
import {
  flowerSaleBarcodeMatch,
  flowerSaleGoodsCategory,
  flowerSaleHallChips,
  flowerSaleTileInCategory,
  flowerSaleMatchesQuery,
  flowerSaleNormalizeQuery,
} from './flower-sale-hall'

describe('flower sale hall helpers', () => {
  it('normalizes ё and case for search', () => {
    expect(flowerSaleNormalizeQuery('Ёлка')).toBe('елка')
    expect(flowerSaleMatchesQuery('Роза красная, 60 см', '', 'роз')).toBe(true)
    expect(flowerSaleMatchesQuery('Роза красная, 60 см', '', 'тюльпан')).toBe(false)
  })

  it('matches barcode exactly for scanner Enter', () => {
    const tiles = [
      { itemId: 'a', barcode: '4607001000011' },
      { itemId: 'b', barcode: '' },
    ]
    expect(flowerSaleBarcodeMatch(tiles, '4607001000011')?.itemId).toBe('a')
    expect(flowerSaleBarcodeMatch(tiles, 'роз')).toBeUndefined()
  })

  const tiles = [
    { stock: 5, kind: 'flower' as const, catalogCategory: 'Цветы', artKey: 'rose' },
    { stock: 3, kind: 'green' as const },
    { stock: 4, kind: 'pack' as const },
    { stock: 7, kind: 'pack' as const, catalogCategory: 'Свечи' },
    { stock: 2, kind: 'pack' as const, artKey: 'mug' },
    { stock: 0, kind: 'pack' as const, catalogCategory: 'Шары' },
  ]

  it('resolves goods category by name, then by artKey guess', () => {
    expect(flowerSaleGoodsCategory({ catalogCategory: 'свечи' }, FLOWER_CATALOG_BUILTIN)?.id).toBe('cat_candles')
    expect(flowerSaleGoodsCategory({ artKey: 'mug' }, FLOWER_CATALOG_BUILTIN)?.id).toBe('cat_mugs')
    expect(flowerSaleGoodsCategory({ catalogCategory: 'Цветы', artKey: 'rose' }, FLOWER_CATALOG_BUILTIN)).toBeUndefined()
  })

  it('builds chips: type filters, goods categories with stock, remaining pack', () => {
    const chips = flowerSaleHallChips(tiles, FLOWER_CATALOG_BUILTIN, { showOutOfStock: false })
    expect(chips.map(chip => chip.label)).toEqual(['Все', 'Цветы', 'Зелень', 'Свечи', 'Кружки', 'Упаковка'])
    expect(chips.find(chip => chip.id === 'pack')?.count).toBe(1)
    expect(flowerSaleHallChips(tiles, FLOWER_CATALOG_BUILTIN, { showOutOfStock: true }).map(chip => chip.label)).toContain('Шары')
  })

  it('skips hidden goods categories and keeps their rows under Упаковка', () => {
    const hidden = FLOWER_CATALOG_BUILTIN.map(category => category.id === 'cat_candles' ? { ...category, hidden: true } : category)
    const chips = flowerSaleHallChips(tiles, hidden, { showOutOfStock: false })
    expect(chips.map(chip => chip.label)).not.toContain('Свечи')
    expect(chips.find(chip => chip.id === 'pack')?.count).toBe(2)
  })

  it('filters tiles by chip', () => {
    expect(flowerSaleTileInCategory(tiles[3]!, 'cat:cat_candles', FLOWER_CATALOG_BUILTIN)).toBe(true)
    expect(flowerSaleTileInCategory(tiles[3]!, 'pack', FLOWER_CATALOG_BUILTIN)).toBe(false)
    expect(flowerSaleTileInCategory(tiles[2]!, 'pack', FLOWER_CATALOG_BUILTIN)).toBe(true)
    expect(flowerSaleTileInCategory(tiles[0]!, 'flower', FLOWER_CATALOG_BUILTIN)).toBe(true)
  })
})
