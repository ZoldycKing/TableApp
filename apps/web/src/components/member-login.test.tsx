// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const actions = vi.hoisted(() => ({
  request: vi.fn(),
  consume: vi.fn(),
  totp: vi.fn(),
  push: vi.fn(),
}))

vi.mock('@/app/auth-actions', () => ({
  requestMemberLoginAction: actions.request,
  consumeMemberCodeAction: actions.consume,
  consumeTotpAction: actions.totp,
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: actions.push }) }))
vi.mock('@/components/resend-code', () => ({
  ResendCode: ({ busy, onResend }: { busy: boolean; onResend: () => Promise<unknown> }) => (
    <button type="button" disabled={busy} onClick={() => void onResend()}>Повторить код</button>
  ),
}))

const { MemberLogin } = await import('./member-login')

beforeEach(() => {
  actions.request.mockReset().mockResolvedValue({ ok: true, delivered: true, hint: null, via: 'sent' })
  actions.consume.mockReset().mockResolvedValue({ ok: true, go: 'workspace' })
  actions.totp.mockReset().mockResolvedValue({ ok: true, go: 'workspace' })
  actions.push.mockReset()
})
afterEach(cleanup)

describe('MemberLogin kit flow', () => {
  it('renders empty state with kit segmented intent and email field', () => {
    render(<MemberLogin initialError={null} />)
    expect(screen.getByRole('heading', { name: 'Вход в Scatta' })).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Куда входите' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Своё пространство' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('textbox', { name: 'Ваша почта' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Получить код' })).toBeTruthy()
    expect(document.querySelector('select')).toBeNull()
  })

  it('shows an email field error without calling the server', async () => {
    render(<MemberLogin initialError={null} />)
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))
    expect(await screen.findByText('Введите корректный адрес почты')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Ваша почта' }).getAttribute('aria-invalid')).toBe('true')
    expect(actions.request).not.toHaveBeenCalled()
  })

  it('requests a code and opens the code step', async () => {
    render(<MemberLogin initialError={null} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Рабочее приложение' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Ваша почта' }), { target: { value: 'staff@example.invalid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))
    expect(await screen.findByRole('heading', { name: 'Введите код' })).toBeTruthy()
    expect(actions.request).toHaveBeenCalledExactlyOnceWith('staff@example.invalid', 'staff')
    expect(screen.getByRole('textbox', { name: 'Код из письма' })).toBeTruthy()
  })

  it('keeps the code and shows an error when confirmation rejects', async () => {
    actions.consume.mockResolvedValueOnce({ ok: false, error: 'Неверный код. Осталось попыток: 4' })
    render(<MemberLogin initialError={null} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Ваша почта' }), { target: { value: 'owner@example.invalid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))
    await screen.findByRole('textbox', { name: 'Код из письма' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Код из письма' }), { target: { value: '000000' } })
    fireEvent.click(screen.getByRole('button', { name: 'Войти' }))
    expect(await screen.findByText(/Неверный код/)).toBeTruthy()
    expect((screen.getByRole('textbox', { name: 'Код из письма' }) as HTMLInputElement).value).toBe('000000')
    expect(actions.push).not.toHaveBeenCalled()
  })

  it('redirects after a valid code', async () => {
    render(<MemberLogin initialError={null} next="/import" />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Ваша почта' }), { target: { value: 'owner@example.invalid' } })
    fireEvent.click(screen.getByRole('button', { name: 'Получить код' }))
    await screen.findByRole('textbox', { name: 'Код из письма' })
    fireEvent.change(screen.getByRole('textbox', { name: 'Код из письма' }), { target: { value: '123456' } })
    fireEvent.click(screen.getByRole('button', { name: 'Войти' }))
    await waitFor(() => expect(actions.push).toHaveBeenCalledExactlyOnceWith('/import'))
  })

  it('shows the nowhere state from an auth redirect', () => {
    render(<MemberLogin initialError={null} initialNowhere />)
    expect(screen.getByRole('heading', { name: 'Почта подтверждена' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Создать своё пространство' })).toBeTruthy()
  })

  it('surfaces initial link errors on the empty form', () => {
    render(<MemberLogin initialError="Ссылка уже использована" />)
    expect(screen.getByRole('alert').textContent).toBe('Ссылка уже использована')
  })
})
