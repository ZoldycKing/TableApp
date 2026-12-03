import { describe, expect, it } from 'vitest'
import {
  FLOWER_CATALOG_BUILTIN,
  flowerCatalogResolveCategory,
  flowerCatalogStockKind,
} from './flower-catalog-shared'

describe('flower catalog defaults', () => {
  it('ships hidden Зелень and Упаковка categories', () => {
    const hidden = FLOWER_CATALOG_BUILTIN.filter(category => category.hidden).map(category => category.name)
    expect(hidden).toEqual(['Зелень', 'Упаковка'])
  })

  it('resolves an empty category from the stock type', () => {
    const types = { flower: 'f', green: 'g', pack: 'p' }
    const resolve = (typeId: string) => flowerCatalogResolveCategory({ stockKind: flowerCatalogStockKind(typeId, types) }, FLOWER_CATALOG_BUILTIN)?.name
    expect(resolve('f')).toBe('Цветы')
    expect(resolve('g')).toBe('Зелень')
    expect(resolve('p')).toBe('Упаковка')
    expect(resolve('x')).toBeUndefined()
  })

  it('keeps explicit category and goods art ahead of the type', () => {
    expect(flowerCatalogResolveCategory({ categoryName: 'Вазы', stockKind: 'pack' }, FLOWER_CATALOG_BUILTIN)?.name).toBe('Вазы')
    expect(flowerCatalogResolveCategory({ artKey: 'candle', stockKind: 'pack' }, FLOWER_CATALOG_BUILTIN)?.name).toBe('Свечи')
  })
})
