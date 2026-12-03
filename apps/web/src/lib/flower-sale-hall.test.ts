import { describe, expect, it } from 'vitest'
import {
  flowerSaleBarcodeMatch,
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
})
