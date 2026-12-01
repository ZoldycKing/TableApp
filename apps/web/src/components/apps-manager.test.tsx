// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppsManager } from './apps-manager'

const mocks = vi.hoisted(() => ({ deleteApp: vi.fn(), refresh: vi.fn() }))
vi.mock('@/app/app-actions', () => ({ deleteAppAction: mocks.deleteApp }))
vi.mock('next/navigation', () => ({ useRouter: () => mocks }))
afterEach(() => { cleanup(); vi.resetAllMocks() })

const draft = {
  id: 'app-1',
  name: 'Shop',
  screens: 5,
  updatedAt: '2026-11-24T10:00:00Z',
  published: false,
}
const published = {
  ...draft,
  id: 'app-2',
  name: 'Продажи с очень длинным названием для проверки обрезки',
  published: true,
  hasUnpublishedChanges: true,
  updatedAt: '2026-11-24T12:00:00Z',
}

describe('apps card grid', () => {
  it('renders cards with status, screen plural and updated date', () => {
    const ui = render(<AppsManager apps={[draft, published]} canCreate />)
    expect(ui.getByText('Черновик')).toBeTruthy()
    expect(ui.getByText('Есть изменения')).toBeTruthy()
    expect(ui.getAllByText(/5 экранов/).length).toBeGreaterThan(0)
    expect(ui.getAllByText(/24\.11\.2026/).length).toBeGreaterThan(0)
    expect(ui.getByRole('link', { name: 'Открыть «Shop»' }).getAttribute('href')).toBe('/apps/app-1')
    expect(ui.getByRole('link', { name: /Новое приложение/ }).getAttribute('href')).toBe('/apps/new')
  })

  it('keeps delete behind the card menu and confirms in a centered modal', async () => {
    mocks.deleteApp.mockResolvedValue({ ok: true })
    const ui = render(<AppsManager apps={[draft]} canCreate />)
    expect(ui.queryByRole('button', { name: 'Удалить' })).toBeNull()
    fireEvent.click(ui.getByRole('button', { name: 'Действия с «Shop»' }))
    fireEvent.click(ui.getByRole('menuitem', { name: 'Удалить' }))
    expect(ui.getByRole('dialog', { name: /Удалить «Shop»/ })).toBeTruthy()
    fireEvent.click(ui.getByRole('button', { name: 'Удалить' }))
    await waitFor(() => expect(mocks.deleteApp).toHaveBeenCalledWith('app-1'))
  })

  it('shows an empty state with a create CTA', () => {
    const ui = render(<AppsManager apps={[]} canEdit canCreate />)
    expect(ui.getByText('Приложений пока нет')).toBeTruthy()
    expect(ui.getByRole('link', { name: 'Создать приложение' }).getAttribute('href')).toBe('/apps/new')
  })

  it('hides delete and create when the member can only view', () => {
    const ui = render(<AppsManager apps={[draft]} canEdit={false} canCreate={false} />)
    expect(ui.queryByRole('button', { name: /Действия/ })).toBeNull()
    expect(ui.queryByRole('link', { name: /Новое приложение/ })).toBeNull()
    expect(ui.getByRole('status').textContent).toMatch(/только для просмотра/)
  })
})
