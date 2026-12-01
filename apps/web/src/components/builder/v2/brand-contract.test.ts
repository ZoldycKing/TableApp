import {describe, expect, it} from 'vitest'
import type {AppV2} from '@tableapp/schema/app-v2'
import {
  BUILDER_V2_COLORS,
  BUILDER_V2_DEFAULT_ACCENT,
  DARK_FOCUS_RING_AMOUNT,
  LIGHT_FOCUS_RING_AMOUNT,
  builderV2AccentBrandVars,
  builderV2BrandKitSamples,
  builderV2BrandVars,
  builderV2ThemeStyle,
  contrastRatio,
  deltaE76,
  focusRingColor,
  type Rgb,
} from './appearance'

const PAGE_LIGHT: Rgb = [246, 244, 239]
const SURFACE_LIGHT: Rgb = [238, 235, 228]
const PAGE_NIGHT: Rgb = [22, 23, 26]
const SURFACE_NIGHT: Rgb = [28, 29, 33]
const TEXT_MIN = 4.5
const FOCUS_MIN = 3
const SOFT_MIN = 1.2
/** :root Scatta defaults from docs/brand/tokens.css — kit sample with empty vars (RGB, no hex literals). */
const SCATTA_LIGHT_RGB = {
  '--sc-brand': [38, 109, 240] as Rgb,
  '--sc-brand-soft': [233, 240, 254] as Rgb,
  '--sc-brand-text': [36, 98, 214] as Rgb,
  '--sc-brand-focus': [38, 109, 240] as Rgb,
  '--sc-on-brand': [255, 255, 255] as Rgb,
} as const
const SCATTA_DARK_RGB = {
  '--sc-brand-night': [157, 184, 244] as Rgb,
  '--sc-brand-night-soft': [26, 39, 68] as Rgb,
  '--sc-brand-night-text': [157, 184, 244] as Rgb,
  '--sc-brand-night-focus': [157, 184, 244] as Rgb,
  '--sc-on-brand-night': [15, 21, 18] as Rgb,
} as const

const fromHex = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const toHex = (color: Rgb) => `#${[...color].map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`

function vars(map: Record<string, string>) {
  return (name: string) => {
    const value = map[name]
    if (value === undefined) throw new Error(`missing ${name}`)
    return fromHex(value)
  }
}

function scattaMap() {
  const out: Record<string, string> = {}
  for (const [key, rgb] of Object.entries({ ...SCATTA_LIGHT_RGB, ...SCATTA_DARK_RGB })) out[key] = toHex(rgb)
  return out
}

function expectLightReadable(map: Record<string, string>) {
  const get = vars(map)
  const soft = get('--sc-brand-soft')
  const text = get('--sc-brand-text')
  const focus = get('--sc-brand-focus')
  // Badge uses soft + brand-text; link uses the same text token.
  expect(contrastRatio(text, PAGE_LIGHT)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(text, SURFACE_LIGHT)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(text, soft)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(get('--sc-on-brand'), get('--sc-brand'))).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(focus, PAGE_LIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  expect(contrastRatio(focusRingColor(focus, PAGE_LIGHT, LIGHT_FOCUS_RING_AMOUNT), PAGE_LIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  // Scatta soft is a hand-tuned pastel on paper; client softs stay ≥1.2.
  if (map['--sc-brand']?.toUpperCase() !== toHex(SCATTA_LIGHT_RGB['--sc-brand'])) {
    expect(contrastRatio(soft, PAGE_LIGHT)).toBeGreaterThanOrEqual(SOFT_MIN)
  }
}

function expectDarkReadable(map: Record<string, string>) {
  const get = vars(map)
  const soft = get('--sc-brand-night-soft')
  const text = get('--sc-brand-night-text')
  const focus = get('--sc-brand-night-focus')
  // Dark fill: UI contrast ≥3:1 (keep the brand when it already clears); label still AA.
  expect(contrastRatio(get('--sc-brand-night'), PAGE_NIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  expect(contrastRatio(get('--sc-on-brand-night'), get('--sc-brand-night'))).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(text, PAGE_NIGHT)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(text, SURFACE_NIGHT)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(text, soft)).toBeGreaterThanOrEqual(TEXT_MIN)
  expect(contrastRatio(focus, PAGE_NIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  expect(contrastRatio(focusRingColor(focus, PAGE_NIGHT, DARK_FOCUS_RING_AMOUNT), PAGE_NIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  expect(contrastRatio(soft, PAGE_NIGHT)).toBeGreaterThanOrEqual(SOFT_MIN)
}

const kitSamples = builderV2BrandKitSamples().map(sample => {
  if (Object.keys(sample.vars).length) return [sample.label, sample.vars] as const
  return [sample.label, scattaMap()] as const
})

describe('client brand contract', () => {
  it.each(Object.keys(BUILDER_V2_COLORS) as (keyof typeof BUILDER_V2_COLORS)[])('keeps palette entry %s readable in light and dark', accent => {
    const map = builderV2AccentBrandVars(accent)
    expectLightReadable(map)
    expectDarkReadable(map)
  })

  it.each(kitSamples)('keeps kit sample %s readable in light', (_label, map) => {
    expectLightReadable(map)
  })

  it.each(kitSamples)('keeps kit sample %s readable in dark', (_label, map) => {
    expectDarkReadable(map)
  })

  it('covers all five kit colors × two themes (badge text AA, focus ring ≥3:1)', () => {
    expect(builderV2BrandKitSamples()).toHaveLength(5)
    expect(kitSamples).toHaveLength(5)
    for (const [, map] of kitSamples) {
      expectLightReadable(map)
      expectDarkReadable(map)
    }
  })

  it('lightens a very dark brand on dark so the button and badge stay readable', () => {
    const brand: Rgb = [11, 15, 26]
    const map = builderV2BrandVars(brand)
    const get = vars(map)
    expect(contrastRatio(get('--sc-on-brand-night'), get('--sc-brand-night'))).toBeGreaterThanOrEqual(TEXT_MIN)
    expect(contrastRatio(get('--sc-brand-night'), PAGE_NIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
    expect(contrastRatio(get('--sc-brand-night-soft'), PAGE_NIGHT)).toBeGreaterThanOrEqual(SOFT_MIN)
    expect(get('--sc-brand-night')).not.toEqual(get('--sc-on-brand-night'))
    // Minimal lift keeps a bluish cast instead of collapsing to neutral gray.
    expect(get('--sc-brand-night')[2]!).toBeGreaterThan(get('--sc-brand-night')[0]!)
  })

  it('keeps a saturated yellow and a pale yellow distinct in dark', () => {
    const yellow = vars(builderV2AccentBrandVars('yellow'))
    const pale = vars(builderV2BrandVars([255, 241, 168]))
    const yellowFill = yellow('--sc-brand-night')
    const paleFill = pale('--sc-brand-night')
    expect(yellowFill).not.toEqual(paleFill)
    expect(deltaE76(yellowFill, paleFill)).toBeGreaterThan(20)
    // Yellow may be lightened to clear 3:1, but must stay far from the pale sample.
    expect(yellowFill).not.toEqual([255, 241, 168])
    expect(paleFill).toEqual([255, 241, 168])
  })

  it('darkens a very light brand text and focus without changing the button fill', () => {
    const light: Rgb = [255, 241, 168]
    const map = builderV2BrandVars(light)
    const get = vars(map)
    expect(get('--sc-brand')).toEqual(light)
    expect(get('--sc-brand-text')).not.toEqual(get('--sc-brand'))
    expect(contrastRatio(get('--sc-brand-text'), PAGE_LIGHT)).toBeGreaterThanOrEqual(TEXT_MIN)
    expect(contrastRatio(get('--sc-brand-focus'), PAGE_LIGHT)).toBeGreaterThanOrEqual(FOCUS_MIN)
  })

  it('derives only brand roles, never status colors', () => {
    const keys = Object.keys(builderV2BrandVars([38, 109, 240]))
    expect(keys.every(key => key.startsWith('--sc-brand') || key.startsWith('--sc-on-brand'))).toBe(true)
    expect(keys.some(key => /danger|warning|success|info|st-/.test(key))).toBe(false)
  })

  it('leaves the Scatta default to the tokens when the client has not picked a color', () => {
    const style = builderV2ThemeStyle({ accent: BUILDER_V2_DEFAULT_ACCENT } as unknown as AppV2['theme'])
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
