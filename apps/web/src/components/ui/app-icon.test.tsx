// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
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
})
