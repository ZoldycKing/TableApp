/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppPaymentShopPublic } from '@tableapp/schema'
import { AppPaymentSettings } from './app-payment-settings'

const actions = vi.hoisted(() => ({
  saveAppPaymentShopAction: vi.fn(),
  testAppPaymentShopAction: vi.fn(),
  disconnectAppPaymentShopAction: vi.fn(),
}))

vi.mock('@/app/app-payment-actions', () => actions)

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const emptyShop: AppPaymentShopPublic = {
  connected: false,
  shopIdMasked: null,
  secretMasked: null,
  fiscalEnabled: false,
  lastCheckOk: null,
  lastCheckAt: null,
  connectedAt: null,
  available: true,
  reason: null,
}

const connectedShop: AppPaymentShopPublic = {
  connected: true,
  shopIdMasked: '••••1234',
  secretMasked: '••••key1',
  fiscalEnabled: true,
  lastCheckOk: true,
  lastCheckAt: '2026-03-15T12:00:00.000Z',
  connectedAt: '2026-03-15T12:00:00.000Z',
  available: true,
  reason: null,
}

describe('AppPaymentSettings', () => {
  it('пустое состояние', () => {
    render(<AppPaymentSettings appId="app_1" appName="Заказы" initial={emptyShop} />)
    expect(screen.getByRole('heading', { name: 'Оплата' })).toBeTruthy()
    expect(screen.getByText('Магазин ещё не подключён')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Подключить магазин' })).toBeTruthy()
    expect(screen.queryByText(/PAYMENTS_/)).toBeNull()
    expect(screen.queryByText(/mock/i)).toBeNull()
  })

  it('отказ не-владельцу', () => {
    render(<AppPaymentSettings appId="app_1" appName="Заказы" initial={null} denied />)
    expect(screen.getByText('Настройки недоступны')).toBeTruthy()
  })

  it('недоступно по тарифу или флагу', () => {
    render(<AppPaymentSettings
      appId="app_1"
      appName="Заказы"
      initial={{
        ...emptyShop,
        available: false,
        reason: 'Оплата в приложениях входит в тарифы «Бизнес» и «Масштаб»',
      }}
    />)
    expect(screen.getByText('Пока недоступно')).toBeTruthy()
    expect(screen.getByText(/Бизнес/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Подключить магазин' })).toHaveProperty('disabled', true)
  })

  it('открывает форму и проверяет подключение', async () => {
    actions.testAppPaymentShopAction.mockResolvedValue({ ok: true })
    render(<AppPaymentSettings appId="app_1" appName="Заказы" initial={emptyShop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Подключить магазин' }))
    fireEvent.change(screen.getByLabelText('Идентификатор магазина'), { target: { value: 'shop_1234' } })
    fireEvent.change(screen.getByLabelText('Секретный ключ'), { target: { value: 'test_secret_ok' } })
    fireEvent.click(screen.getByRole('button', { name: 'Проверить подключение' }))
    await waitFor(() => {
      expect(screen.getByText('Подключение проверено')).toBeTruthy()
    })
    expect(actions.testAppPaymentShopAction).toHaveBeenCalled()
  })

  it('подключённый магазин показывает маски и дату', () => {
    render(<AppPaymentSettings appId="app_1" appName="Заказы" initial={connectedShop} />)
    expect(screen.getByText('Подключено')).toBeTruthy()
    expect(screen.getByText(/••••1234/)).toBeTruthy()
    expect(screen.getByText(/чеки 54-ФЗ/)).toBeTruthy()
    expect(screen.getByText('Подключено 15.03.2026')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Проверить подключение' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Изменить' })).toBeTruthy()
  })

  it('сохраняет магазин после формы', async () => {
    actions.saveAppPaymentShopAction.mockResolvedValue({ ok: true, shop: connectedShop })
    render(<AppPaymentSettings appId="app_1" appName="Заказы" initial={emptyShop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Подключить магазин' }))
    fireEvent.change(screen.getByLabelText('Идентификатор магазина'), { target: { value: 'shop_1234' } })
    fireEvent.change(screen.getByLabelText('Секретный ключ'), { target: { value: 'test_secret_ok' } })
    fireEvent.click(screen.getByRole('button', { name: 'Подключить' }))
    await waitFor(() => {
      expect(screen.getByText('Подключено')).toBeTruthy()
    })
    expect(actions.saveAppPaymentShopAction).toHaveBeenCalled()
  })
})
