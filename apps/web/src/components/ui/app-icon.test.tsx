// @vitest-environment jsdom
import { APP_MARK_KEYS } from '@tableapp/schema/app-marks'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { APP_GLYPHS } from './app-icon-glyphs'
import { AppIcon } from './app-icon'

afterEach(cleanup)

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

  it('каждый ключ значка рендерит свой уникальный глиф без дублей', () => {
    expect(Object.keys(APP_GLYPHS).sort()).toEqual([...APP_MARK_KEYS].sort())
    const signatures = new Map<string, string>()
    const byMark: Record<string, string> = {}
    for (const mark of APP_MARK_KEYS) {
      const { container } = render(<AppIcon mark={mark} name={mark} />)
      const svg = container.querySelector('svg')
      expect(svg, mark).not.toBeNull()
      const signature = (svg?.innerHTML ?? '').replace(/\s+/g, ' ').trim()
      expect(signature.length, mark).toBeGreaterThan(10)
      const clash = signatures.get(signature)
      expect(clash, `${mark} совпал с ${clash}`).toBeUndefined()
      signatures.set(signature, mark)
      byMark[mark] = signature
      cleanup()
    }
    expect(byMark.medical).not.toBe(byMark.car)
    expect(byMark.dental).not.toBe(byMark.car)
    expect(byMark.clothes).not.toBe(byMark.devices)
    expect(byMark.medical).toMatch(/9\.5 3\.5h5v6/)
    expect(byMark.clothes).toMatch(/8\.5 3\.5 4 6/)
  })
})
