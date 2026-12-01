/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmTestPayment } from './confirm-test-payment'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/app/pay/actions', () => ({ confirmTestPaymentAction: vi.fn() }))

afterEach(() => cleanup())

describe('ConfirmTestPayment', () => {
  it('shows one primary confirm action while waiting', () => {
    render(<ConfirmTestPayment id="pay_x" done={false} />)
    expect(screen.getByRole('button', { name: 'Подтвердить оплату' }).getAttribute('data-variant')).toBe('primary')
    expect(screen.getByRole('button', { name: 'Отменить платёж' }).getAttribute('data-variant')).toBe('secondary')
    expect(screen.queryAllByRole('button').filter((btn) => btn.getAttribute('data-variant') === 'primary')).toHaveLength(1)
  })

  it('renders loading demo without a second primary', () => {
    render(<ConfirmTestPayment id="pay_x" done={false} demo="loading" />)
    expect(screen.getByRole('button', { name: /Применяем/ }).getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('button', { name: 'Отменить платёж' }).hasAttribute('disabled')).toBe(true)
  })

  it('shows error demo alert and success CTA when done', () => {
    const { rerender } = render(<ConfirmTestPayment id="pay_x" done={false} demo="error" />)
    expect(screen.getByRole('alert').textContent).toMatch(/не найден у провайдера/i)
    rerender(<ConfirmTestPayment id="pay_x" done />)
    expect(screen.getByRole('link', { name: 'К использованию' }).getAttribute('data-variant')).toBe('primary')
    expect(screen.getByRole('button', { name: 'Вернуть деньги' }).getAttribute('data-variant')).toBe('secondary')
  })
})
