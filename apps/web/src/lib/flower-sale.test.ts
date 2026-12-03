import { describe, expect, it } from 'vitest'
import { flowerBouquetPricing, serializeFlowerBouquetLines } from './flower-bouquet-shared'
import {
  FLOWER_SALE_DEFAULT_NAME,
  flowerSalePaymentLabel,
  flowerSalePositionsWord,
  flowerSaleStemPrice,
  flowerSaleWord,
} from './flower-sale-shared'

describe('flower sale shared', () => {
  it('labels payments and plurals', () => {
    expect(FLOWER_SALE_DEFAULT_NAME).toBe('Свой букет')
    expect(flowerSalePaymentLabel('cash')).toBe('Наличные')
    expect(flowerSalePaymentLabel('card')).toBe('Карта')
    expect(flowerSalePaymentLabel('transfer')).toBe('Перевод')
    expect(flowerSalePositionsWord(1)).toBe('позиция')
    expect(flowerSalePositionsWord(3)).toBe('позиции')
    expect(flowerSalePositionsWord(5)).toBe('позиций')
    expect(flowerSaleWord(1)).toBe('продажа')
    expect(flowerSaleWord(2)).toBe('продажи')
    expect(flowerSaleWord(5)).toBe('продаж')
  })

  it('prices a stem for the client with markup rounded to 10 ₽', () => {
    expect(flowerSaleStemPrice(85, 100)).toBe(170)
    expect(flowerSaleStemPrice(45, 100)).toBe(90)
    expect(flowerSaleStemPrice(0, 100)).toBe(0)
  })

  it('reuses bouquet pricing for a custom counter bouquet', () => {
    const stockById = new Map([
      ['rose', { id: 'rose', name: 'Роза красная, 60 см', cost: 85, stock: 90 }],
      ['euc', { id: 'euc', name: 'Эвкалипт', cost: 30, stock: 22 }],
      ['kraft', { id: 'kraft', name: 'Бумага крафт', cost: 18, stock: 31 }],
    ])
    const lines = [
      { itemId: 'rose', name: 'Роза красная, 60 см', qty: 7 },
      { itemId: 'euc', name: 'Эвкалипт', qty: 2 },
      { itemId: 'kraft', name: 'Бумага крафт', qty: 1 },
    ]
    const priced = flowerBouquetPricing({ lines, stockById, markupPercent: 100 })
    expect(priced.cost).toBe(673)
    expect(priced.price).toBe(1350)
    expect(priced.clientCompositionText).toContain('роз')
    expect(serializeFlowerBouquetLines(lines)).toContain('"itemId":"rose"')
  })
})
