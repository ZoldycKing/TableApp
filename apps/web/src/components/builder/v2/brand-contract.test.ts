import {describe, expect, it} from 'vitest'
import type {AppV2} from '@tableapp/schema/app-v2'
import {
  BUILDER_V2_COLORS,
  builderV2AccentBrandVars,
  builderV2BrandKitSamples,
  builderV2BrandVars,
  builderV2ThemeStyle,
  contrastRatio,
  type Rgb,
} from './appearance'

const PAGE_LIGHT: Rgb = [246, 244, 239]
const PAGE_NIGHT: Rgb = [12, 12, 13]
const MIN = 4.5

const fromHex = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb

function vars(map: Record<string, string>) {
  return (name: string) => {
    const value = map[name]
    if (value === undefined) throw new Error(`missing ${name}`)
    return fromHex(value)
  }
}

function expectReadable(map: Record<string, string>) {
  const get = vars(map)
  const soft = get('--sc-brand-soft')
  const nightSoft = get('--sc-brand-night-soft')
  expect(contrastRatio(get('--sc-brand-text'), PAGE_LIGHT)).toBeGreaterThanOrEqual(MIN)
  expect(contrastRatio(get('--sc-brand-text'), soft)).toBeGreaterThanOrEqual(MIN)
  expect(contrastRatio(get('--sc-on-brand'), get('--sc-brand'))).toBeGreaterThanOrEqual(MIN)
  expect(contrastRatio(get('--sc-brand-night'), PAGE_NIGHT)).toBeGreaterThanOrEqual(MIN)
  expect(contrastRatio(get('--sc-brand-night'), nightSoft)).toBeGreaterThanOrEqual(MIN)
  expect(contrastRatio(get('--sc-on-brand-night'), get('--sc-brand-night'))).toBeGreaterThanOrEqual(MIN)
}

describe('client brand contract', () => {
  it.each(Object.keys(BUILDER_V2_COLORS) as (keyof typeof BUILDER_V2_COLORS)[])('keeps palette entry %s readable', accent => {
    expectReadable(builderV2AccentBrandVars(accent))
  })

  it.each(builderV2BrandKitSamples().filter(sample => Object.keys(sample.vars).length > 0).map(sample => [sample.label, sample.vars] as const))(
    'keeps the preview color %s readable',
    (_label, map) => {
      expectReadable(map)
    },
  )

  it('keeps the very light and very dark previews from losing their labels', () => {
    const light = builderV2BrandVars([255, 241, 168])
    expect(contrastRatio(fromHex(light['--sc-on-brand']!), fromHex(light['--sc-brand']!))).toBeGreaterThanOrEqual(MIN)
    expect(light['--sc-brand-text']).not.toBe(light['--sc-brand'])
    const dark = builderV2BrandVars([11, 15, 26])
    expect(contrastRatio(fromHex(dark['--sc-brand-night']!), PAGE_NIGHT)).toBeGreaterThanOrEqual(MIN)
  })

  it('derives only brand roles, never status colors', () => {
    const keys = Object.keys(builderV2BrandVars([38, 109, 240]))
    expect(keys.every(key => key.startsWith('--sc-brand') || key.startsWith('--sc-on-brand'))).toBe(true)
    expect(keys.some(key => /danger|warning|success|info|st-/.test(key))).toBe(false)
  })

  it('leaves the Scatta default to the tokens when the client has not picked a color', () => {
    const style = builderV2ThemeStyle({ accent: undefined } as unknown as AppV2['theme'])
    expect(Object.keys(style).some(key => key.startsWith('--sc-'))).toBe(false)
    expect(style).not.toHaveProperty('--v2-brand')
  })

  it('keeps --v2-brand as a deprecated alias of the light input and drops --v2-brand-light', () => {
    const style = builderV2ThemeStyle({ accent: 'violet', scheme: 'light', logoKey: null, iconKey: null } as unknown as AppV2['theme']) as Record<string, string>
    expect(style['--v2-brand']).toBe(BUILDER_V2_COLORS.violet[1])
    expect(style['--sc-brand']).toBe(BUILDER_V2_COLORS.violet[1].toUpperCase())
    expect(style).not.toHaveProperty('--v2-brand-light')
  })
})
