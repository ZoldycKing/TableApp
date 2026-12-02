import { describe, expect, it } from 'vitest'
import {
  flowerBouquetCompositionText,
  flowerBouquetPricing,
  flowerBouquetRoundPrice,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
} from './flower-bouquet-shared'

describe('flower bouquet pricing', () => {
  const stock = new Map([
    ['rose', { id: 'rose', name: 'Роза красная, 60 см', cost: 85, stock: 90 }],
    ['euc', { id: 'euc', name: 'Эвкалипт', cost: 30, stock: 22 }],
    ['kraft', { id: 'kraft', name: 'Бумага крафт', cost: 18, stock: 31 }],
    ['tulip', { id: 'tulip', name: 'Тюльпан розовый', cost: 55, stock: 13 }],
  ])

  it('costs from nomenclature unit cost and rounds price to 10 ₽', () => {
    const priced = flowerBouquetPricing({
      lines: [
        { itemId: 'rose', name: 'Роза красная, 60 см', qty: 7 },
        { itemId: 'euc', name: 'Эвкалипт', qty: 2 },
        { itemId: 'kraft', name: 'Бумага крафт', qty: 1 },
      ],
      stockById: stock,
      markupPercent: 100,
    })
    expect(priced.cost).toBe(673)
    expect(flowerBouquetRoundPrice(1346)).toBe(1350)
    expect(priced.price).toBe(1350)
    expect(priced.margin).toBe(677)
    expect(priced.available).toBe(11)
    expect(priced.shortfall).toBeNull()
    expect(priced.compositionText).toContain('роз')
    expect(priced.clientCompositionText).toBe(priced.compositionText)
  })

  it('reports shortfall when stock cannot assemble even one bouquet', () => {
    const priced = flowerBouquetPricing({
      lines: [{ itemId: 'tulip', name: 'Тюльпан розовый', qty: 15 }],
      stockById: stock,
      markupPercent: 100,
    })
    expect(priced.available).toBe(0)
    expect(priced.shortfall).toBe('Тюльпан розовый')
  })

  it('honours manual price override for margin', () => {
    const priced = flowerBouquetPricing({
      lines: [{ itemId: 'rose', qty: 1 }],
      stockById: stock,
      markupPercent: 100,
      manualPrice: true,
      priceOverride: 200,
    })
    expect(priced.price).toBe(200)
    expect(priced.margin).toBe(115)
    expect(priced.manualPrice).toBe(true)
  })

  it('parses and serializes composition lines', () => {
    const raw = serializeFlowerBouquetLines([
      { itemId: 'rose', name: 'Роза', qty: 7 },
      { itemId: '', qty: 2 },
    ])
    expect(parseFlowerBouquetLines(raw)).toEqual([{ itemId: 'rose', name: 'Роза', qty: 7 }])
    expect(parseFlowerBouquetLines('')).toEqual([])
    expect(flowerBouquetCompositionText([{ itemId: 'x', name: 'Эвкалипт', qty: 3 }])).toBe('3 эвкалипта')
  })
})
