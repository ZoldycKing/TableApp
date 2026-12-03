import { describe, expect, it } from 'vitest'
import { flowerSaleDotTint } from './flower-glyph'

describe('flowerSaleDotTint', () => {
  it('maps colour words ahead of species', () => {
    expect(flowerSaleDotTint('Роза белая, 60 см')).toBe('white')
    expect(flowerSaleDotTint('Роза розовая, 60 см')).toBe('pink')
    expect(flowerSaleDotTint('Альстромерия розовая')).toBe('pink')
    expect(flowerSaleDotTint('Гортензия розовая')).toBe('pink')
    expect(flowerSaleDotTint('Роза красная, 60 см')).toBe('rose')
    expect(flowerSaleDotTint('Лента атласная бордо')).toBe('rose')
    expect(flowerSaleDotTint('Гортензия голубая')).toBe('blue')
    expect(flowerSaleDotTint('Пленка синяя')).toBe('blue')
    expect(flowerSaleDotTint('Бумага крафт')).toBe('kraft')
    expect(flowerSaleDotTint('Эвкалипт')).toBe('eucalyptus')
  })
})
