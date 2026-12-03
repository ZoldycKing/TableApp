import { describe, expect, it } from 'vitest'
import {
  flowerBouquetPricing,
  flowerBouquetRoundPrice,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
} from './flower-bouquet-shared'

function stock(map: Record<string, { name: string; cost: number; stock: number }>) {
  return new Map(Object.entries(map).map(([id, value]) => [id, { id, ...value }]))
}

describe('flowerBouquetRoundPrice', () => {
  it('rounds selling price up to nearest 10 ₽', () => {
    expect(flowerBouquetRoundPrice(0)).toBe(0)
    expect(flowerBouquetRoundPrice(673)).toBe(680)
    expect(flowerBouquetRoundPrice(670)).toBe(670)
    expect(flowerBouquetRoundPrice(671)).toBe(680)
    expect(flowerBouquetRoundPrice(1346)).toBe(1350)
  })
})

describe('flowerBouquetPricing', () => {
  const stockById = stock({
    rose: { name: 'Роза красная, 60 см', cost: 85, stock: 90 },
    euc: { name: 'Эвкалипт', cost: 30, stock: 22 },
    kraft: { name: 'Бумага крафт', cost: 18, stock: 31 },
    tulip: { name: 'Тюльпан розовый', cost: 55, stock: 13 },
  })

  it('computes cost, rounded price, margin and available', () => {
    const priced = flowerBouquetPricing({
      lines: [
        { itemId: 'rose', name: 'Роза красная, 60 см', qty: 7 },
        { itemId: 'euc', name: 'Эвкалипт', qty: 2 },
        { itemId: 'kraft', name: 'Бумага крафт', qty: 1 },
      ],
      stockById,
      markupPercent: 100,
    })
    expect(priced.cost).toBe(673)
    expect(priced.price).toBe(1350)
    expect(priced.margin).toBe(677)
    expect(priced.available).toBe(11)
    expect(priced.shortfall).toBeNull()
    expect(priced.compositionText).toMatch(/7 роз/)
    expect(priced.compositionText).toMatch(/крафт/)
    expect(priced.clientCompositionText).toBe('7 роз, 2 эвкалипта')
    expect(priced.clientCompositionText).not.toMatch(/крафт|лент/i)
  })

  it('reports shortfall when stock cannot cover composition', () => {
    const priced = flowerBouquetPricing({
      lines: [
        { itemId: 'tulip', qty: 15 },
        { itemId: 'kraft', qty: 1 },
      ],
      stockById,
      markupPercent: 100,
    })
    expect(priced.available).toBe(0)
    expect(priced.shortfall).toBe('Тюльпан розовый')
  })

  it('keeps pink tulips as тюльпаны (not роз) in client composition', () => {
    const priced = flowerBouquetPricing({
      lines: [
        { itemId: 'rose', name: 'Роза красная, 60 см', qty: 3 },
        { itemId: 'tulip', name: 'Тюльпан розовый', qty: 5 },
        { itemId: 'kraft', name: 'Бумага крафт', qty: 1 },
      ],
      stockById,
      markupPercent: 100,
    })
    expect(priced.clientCompositionText).toBe('3 розы, 5 тюльпанов')
    expect(priced.clientCompositionText).not.toMatch(/крафт|5 роз/i)
  })

  it('respects manual price override', () => {
    const priced = flowerBouquetPricing({
      lines: [{ itemId: 'rose', qty: 1 }],
      stockById,
      markupPercent: 100,
      manualPrice: true,
      priceOverride: 199,
    })
    expect(priced.cost).toBe(85)
    expect(priced.price).toBe(199)
    expect(priced.margin).toBe(114)
    expect(priced.manualPrice).toBe(true)
  })
})

describe('parseFlowerBouquetLines', () => {
  it('keeps valid lines and drops empty composition', () => {
    expect(parseFlowerBouquetLines('{"lines":[]}')).toEqual([])
    expect(parseFlowerBouquetLines('')).toEqual([])
    expect(parseFlowerBouquetLines('{"lines":[{"itemId":"rose","qty":7},{"itemId":"","qty":2}]}')).toEqual([
      { itemId: 'rose', qty: 7 },
    ])
  })

  it('round-trips serialize', () => {
    const raw = serializeFlowerBouquetLines([
      { itemId: 'rose', name: 'Роза', qty: 7 },
      { itemId: 'euc', qty: 2 },
    ])
    expect(parseFlowerBouquetLines(raw)).toEqual([
      { itemId: 'rose', name: 'Роза', qty: 7 },
      { itemId: 'euc', qty: 2 },
    ])
  })
})
