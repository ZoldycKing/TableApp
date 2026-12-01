// @vitest-environment jsdom
import { APP_MARK_KEYS } from '@tableapp/schema/app-marks'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { BUILDER_V2_COLORS, builderV2AccentBrandVars, contrastRatio, type Rgb } from '@/components/builder/v2/appearance'
import { APP_GLYPHS } from './app-icon-glyphs'
import { AppIcon } from './app-icon'

afterEach(cleanup)

function parseHex(hex: string): Rgb {
  return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
}

function mixWhite(color: Rgb): Rgb {
  // CSS: color-mix(in srgb, c 58%, white) → 58% color + 42% white
  return [0, 1, 2].map(i => Math.round(color[i]! * 0.58 + 255 * 0.42)) as unknown as Rgb
}

describe('AppIcon', () => {
  it('рисует знак по названию без подписи для скринридера', () => {
    const { container } = render(<AppIcon name="Барбершоп" size="md" />)
    const tile = container.firstElementChild as HTMLElement
    expect(tile.getAttribute('data-kind')).toBe('glyph')
    expect(tile.getAttribute('aria-hidden')).toBe('true')
    expect(tile.querySelector('svg')).not.toBeNull()
  })

  it('режим «Первая буква» показывает заглавную букву названия', () => {
    const { container } = render(<AppIcon mark="letter" name="ёлка" size="sm" />)
    const tile = container.firstElementChild as HTMLElement
    expect(tile.getAttribute('data-kind')).toBe('letter')
    expect(tile.textContent).toBe('Ё')
    expect(tile.querySelector('svg')).toBeNull()
  })

  it('сохранённый знак важнее автоподбора', () => {
    const saved = render(<AppIcon mark="cafe" name="Фитнес" />).container.innerHTML
    cleanup()
    const cafe = render(<AppIcon mark="cafe" name="Кофейня" />).container.innerHTML
    cleanup()
    const auto = render(<AppIcon name="Фитнес" />).container.innerHTML
    expect(saved).toBe(cafe)
    expect(saved).not.toBe(auto)
  })

  it('подпись задаётся явно, когда значок несёт смысл сам по себе', () => {
    render(<AppIcon name="Клиенты" label="Клиенты в CRM" />)
    expect(screen.getByRole('img', { name: 'Клиенты в CRM' })).toBeTruthy()
  })

  it('каждый ключ APP_MARK_KEYS рендерит уникальный Tabler-глиф', () => {
    expect(Object.keys(APP_GLYPHS).sort()).toEqual([...APP_MARK_KEYS].sort())
    const signatures = new Map<string, string>()
    for (const mark of APP_MARK_KEYS) {
      const { container } = render(<AppIcon mark={mark} name={mark} />)
      const svg = container.querySelector('svg')
      expect(svg, mark).not.toBeNull()
      const signature = (svg?.innerHTML ?? '').replace(/\s+/g, ' ').trim()
      expect(signature.length, mark).toBeGreaterThan(10)
      const clash = signatures.get(signature)
      expect(clash, `${mark} совпал с ${clash}`).toBeUndefined()
      signatures.set(signature, mark)
      cleanup()
    }
  })

  it('глифы без заливки: только stroke-контур Tabler', () => {
    for (const mark of APP_MARK_KEYS) {
      const { container } = render(<AppIcon mark={mark} name={mark} />)
      const svg = container.querySelector('svg')!
      for (const node of svg.querySelectorAll('[fill]')) {
        const fill = node.getAttribute('fill')
        expect(fill === null || fill === 'none' || fill === 'currentColor', mark).toBe(true)
      }
      expect(svg.innerHTML).not.toMatch(/M0 0h24v24H0z/)
      cleanup()
    }
  })

  it('иконка берёт цвет из темы бизнеса (accent → brand soft/text)', () => {
    const accents = ['green', 'rose', 'amber', 'cyan', 'violet'] as const
    for (const accent of accents) {
      const expected = builderV2AccentBrandVars(accent)
      const { container } = render(<AppIcon mark="shop" name="Магазин" accent={accent} />)
      const tile = container.firstElementChild as HTMLElement
      expect(tile.hasAttribute('data-tint')).toBe(true)
      expect(tile.style.getPropertyValue('--tile-soft')).toBe(expected['--sc-brand-soft'])
      expect(tile.style.getPropertyValue('--tile-text')).toBe(expected['--sc-brand-text'])
      expect(tile.style.getPropertyValue('--tile-soft-night')).toBe(expected['--sc-brand-night-soft'])
      expect(tile.style.getPropertyValue('--tile-text-night')).toBe(expected['--sc-brand-night-text'])
      cleanup()
    }
  })

  it('в тёмной теме знак на soft-плитке держит контраст ≥ 3:1 для всех акцентов', () => {
    for (const accent of Object.keys(BUILDER_V2_COLORS) as (keyof typeof BUILDER_V2_COLORS)[]) {
      const vars = builderV2AccentBrandVars(accent)
      const soft = parseHex(vars['--sc-brand-night-soft']!)
      const text = parseHex(vars['--sc-brand-night-text']!)
      const icon = mixWhite(text)
      expect(contrastRatio(icon, soft), accent).toBeGreaterThanOrEqual(3)
    }
  })
})
