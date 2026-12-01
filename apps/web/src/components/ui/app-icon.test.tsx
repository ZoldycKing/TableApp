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

  it('перерисованные значки car/events/tools/flowers сохраняют чистую геометрию', () => {
    const html = (mark: 'car' | 'events' | 'tools' | 'flowers') => {
      const { container } = render(<AppIcon mark={mark} name={mark} />)
      const out = container.querySelector('svg')!
      return out
    }

    const car = html('car')
    const wheels = [...car.querySelectorAll('circle')]
    expect(wheels).toHaveLength(2)
    expect(Number(wheels[0]!.getAttribute('cx')) + Number(wheels[1]!.getAttribute('cx'))).toBe(24)
    expect(wheels[0]!.getAttribute('cy')).toBe(wheels[1]!.getAttribute('cy'))
    cleanup()

    const events = html('events')
    const [outline, perf] = [...events.querySelectorAll('path')]
    expect(outline?.getAttribute('d')).toContain('a2.3 2.3 0 0 0 0 4.6')
    const perfYs = [...(perf?.getAttribute('d')?.matchAll(/M15\.5 (\d+(?:\.\d+)?)v\.6/g) ?? [])].map((m) => Number(m[1]))
    expect(perfYs.length).toBe(3)
    for (const y of perfYs) {
      expect(y).toBeGreaterThanOrEqual(7)
      expect(y + 0.6).toBeLessThanOrEqual(17)
    }
    cleanup()

    const tools = html('tools')
    expect(tools.querySelectorAll('path')).toHaveLength(1)
    expect(tools.querySelector('path')?.getAttribute('d')).toMatch(/Z$/)
    cleanup()

    const flowers = html('flowers')
    expect(flowers.querySelectorAll('path')).toHaveLength(4)
  })
})
