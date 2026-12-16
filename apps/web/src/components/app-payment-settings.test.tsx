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
  shopId: null,
  secretSaved: false,
  keyMode: null,
  fiscalEnabled: false,
  lastCheckOk: null,
  lastCheckAt: null,
  connectedAt: null,
  lastWebhookAt: null,
  webhookUrl: 'https://app.tableapp.ru/api/app-payments/yookassa',
  available: true,
  reason: null,
}

const connectedShop: AppPaymentShopPublic = {
  connected: true,
  shopId: '109087',
  secretSaved: true,
  keyMode: 'test',
  fiscalEnabled: true,
  lastCheckOk: true,
  lastCheckAt: '2026-03-15T12:00:00.000Z',
  connectedAt: '2026-03-15T12:00:00.000Z',
  lastWebhookAt: null,
  webhookUrl: 'https://app.tableapp.ru/api/app-payments/yookassa',
  available: true,
  reason: null,
}

describe('AppPaymentSettings', () => {
  it('пустое состояние без дубля инструкции', () => {
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={emptyShop} />)
    expect(screen.getByRole('heading', { name: 'Оплата' })).toBeTruthy()
    expect(screen.getByText('Магазин ещё не подключён')).toBeTruthy()
    expect(screen.getAllByText(/Укажите идентификатор магазина/).length).toBe(1)
    expect(screen.getByRole('button', { name: 'Подключить магазин' })).toBeTruthy()
    expect(screen.queryByText(/payment\.succeeded/)).toBeNull()
    expect(screen.queryByText(/PAYMENTS_/)).toBeNull()
    expect(screen.queryByText(/mock/i)).toBeNull()
  })

  it('отказ не-владельцу', () => {
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={null} denied />)
    expect(screen.getByText('Настройки недоступны')).toBeTruthy()
  })

  it('недоступно по тарифу', () => {
    render(<AppPaymentSettings
      appId="app_1"
      appName="Запись клиентов"
      initial={{
        ...emptyShop,
        available: false,
        webhookUrl: null,
        reason: 'Оплата в приложениях входит в тарифы «Бизнес» и «Масштаб»',
      }}
    />)
    expect(screen.getByText('Пока недоступно')).toBeTruthy()
    expect(screen.getByText(/Бизнес/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Подключить магазин' })).toHaveProperty('disabled', true)
  })

  it('подключённый магазин: полный shopId, без хвоста ключа, строки', () => {
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={connectedShop} />)
    expect(screen.getAllByText('Подключено').length).toBeGreaterThanOrEqual(1)
    expect(screen.getByText('109087')).toBeTruthy()
    expect(screen.getByText('Ключ сохранён')).toBeTruthy()
    expect(screen.getByText('Тестовый')).toBeTruthy()
    expect(screen.getByText('Передаём')).toBeTruthy()
    expect(screen.getByText('15.03.2026')).toBeTruthy()
    expect(screen.queryByText(/••••/)).toBeNull()
    expect(screen.getByText(/payment\.succeeded/)).toBeTruthy()
    expect(screen.getByText(/Пока не было ни одного уведомления/)).toBeTruthy()
  })

  it('отключение через подтверждение', async () => {
    actions.disconnectAppPaymentShopAction.mockResolvedValue({ ok: true })
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={connectedShop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Отключить' }))
    expect(screen.getByText('Отключить магазин?')).toBeTruthy()
    expect(screen.getByText(/история сохранится/i)).toBeTruthy()
    const confirm = screen.getAllByRole('button', { name: 'Отключить' }).at(-1)!
    fireEvent.click(confirm)
    await waitFor(() => {
      expect(actions.disconnectAppPaymentShopAction).toHaveBeenCalled()
      expect(screen.getByText('Магазин ещё не подключён')).toBeTruthy()
    })
  })

  it('в форме показывает URL уведомлений', () => {
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={emptyShop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Подключить магазин' }))
    expect(screen.getByTitle('https://app.tableapp.ru/api/app-payments/yookassa')).toBeTruthy()
    expect(screen.getByText(/payment\.succeeded/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Скопировать' })).toBeTruthy()
  })

  it('без публичного https показывает подсказку про домен', () => {
    render(<AppPaymentSettings
      appId="app_1"
      appName="Запись клиентов"
      initial={{ ...connectedShop, webhookUrl: null }}
    />)
    expect(screen.getByText('Адрес уведомлений появится после настройки домена')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Скопировать' })).toBeNull()
  })

  it('сохраняет магазин после формы', async () => {
    actions.saveAppPaymentShopAction.mockResolvedValue({ ok: true, shop: connectedShop })
    render(<AppPaymentSettings appId="app_1" appName="Запись клиентов" initial={emptyShop} />)
    fireEvent.click(screen.getByRole('button', { name: 'Подключить магазин' }))
    fireEvent.change(screen.getByLabelText('Идентификатор магазина'), { target: { value: '109087' } })
    fireEvent.change(screen.getByLabelText('Секретный ключ'), { target: { value: 'test_secret_ok' } })
    fireEvent.click(screen.getByRole('button', { name: 'Подключить' }))
    await waitFor(() => {
      expect(screen.getByText('Ключ сохранён')).toBeTruthy()
    })
  })
})
