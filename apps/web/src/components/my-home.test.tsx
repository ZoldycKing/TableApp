// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MyHome } from './my-home'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

vi.mock('@/app/auth-actions', () => ({
  signOutStaffEverywhereAction: vi.fn(),
}))

afterEach(() => cleanup())

describe('MyHome', () => {
  it('keeps owner apps and client businesses in separate sections', () => {
    render(
      <MyHome
        email="owner@example.ru"
        apps={[{ slug: 'shop', name: 'Магазин', businessName: 'Лавка', businessId: 'wsp_a', role: 'owner' }]}
        clientBusinesses={[{ businessId: 'wsp_b', businessName: 'Салон Элая', slug: 'elaya', icon: 'scissors' }]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Ваши приложения', level: 2 })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Где вы клиент' })).toBeTruthy()
    expect(screen.getByRole('link', { name: /Лавка/ }).getAttribute('href')).toBe('/a/shop')
    expect(screen.getByText('Владелец')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Салон Элая/ }).getAttribute('href')).toBe('/a/elaya')
    expect(screen.queryByText(/заказ|статус|сообщени|непрочитан/i)).toBeNull()
  })

  it('does not duplicate app name when it matches the business title', () => {
    render(
      <MyHome
        email="owner@example.ru"
        apps={[{ slug: 'dost', name: 'Доставки', businessName: 'Доставки', businessId: 'wsp_a', role: 'staff' }]}
        clientBusinesses={[]}
      />,
    )
    expect(screen.getByText('Доставки')).toBeTruthy()
    expect(screen.getByText('Сотрудник')).toBeTruthy()
    expect(screen.getAllByText('Доставки')).toHaveLength(1)
  })

  it('omits the second line when there is no role and names match', () => {
    render(
      <MyHome
        email="owner@example.ru"
        apps={[{ slug: 'same', name: 'Одно', businessName: 'Одно', businessId: 'wsp_a' }]}
        clientBusinesses={[]}
      />,
    )
    expect(screen.getByText('Одно')).toBeTruthy()
    expect(screen.queryByText('Владелец')).toBeNull()
    expect(screen.queryByText('Сотрудник')).toBeNull()
  })

  it('leads with client directory when there are no working apps', () => {
    render(
      <MyHome
        email="client@example.ru"
        apps={[]}
        clientBusinesses={[{ businessId: 'wsp_c', businessName: 'Мастерская Норд', slug: 'nord', icon: 'wrench' }]}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Где вы бываете', level: 1 })).toBeTruthy()
    const headings = screen.getAllByRole('heading', { level: 2 }).map(node => node.textContent)
    expect(headings[0]).toBe('Где вы клиент')
    expect(headings[1]).toBe('Рабочие приложения')
  })

  it('renders a single empty state when both lists are empty', () => {
    render(<MyHome email="empty@example.ru" apps={[]} clientBusinesses={[]} />)
    expect(screen.getByText('Здесь пока пусто')).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Где вы клиент' })).toBeNull()
  })

  it('client rows expose only the business name (no counts or statuses)', () => {
    render(
      <MyHome
        email="client@example.ru"
        apps={[]}
        clientBusinesses={[{ businessId: 'wsp_d', businessName: 'Только имя', slug: 'only', icon: 'building' }]}
      />,
    )
    const clientSection = screen.getByRole('region', { name: 'Где вы клиент' })
    expect(clientSection.textContent).toContain('Только имя')
    expect(clientSection.textContent).not.toMatch(/заказ|статус|сообщени|непрочитан|\d+\s*(шт|заказ)/i)
  })
})
