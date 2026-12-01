// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn(), push: vi.fn() }))
vi.mock('@/app/business-actions', () => ({ saveBusinessProfileAction: mocks.save }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mocks.refresh, push: mocks.push }) }))
const { BusinessSettings } = await import('./business-settings')
const profile = { name: 'Магазин', location: 'Москва', phone: '+7 900 000-00-00' }

beforeEach(() => {
  mocks.save.mockReset()
  mocks.refresh.mockReset()
  mocks.push.mockReset()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

function attemptUnload() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

function renderSettings(canEdit = true) {
  const visit = vi.fn((event: React.MouseEvent<HTMLAnchorElement>) => event.preventDefault())
  const result = render(<><BusinessSettings profile={profile} canEdit={canEdit} /><a href="/import" onClick={visit}>Загрузить файл</a></>)
  return { ...result, visit }
}

describe('business profile explicit save and navigation', () => {
  it('keeps optional setup contacts and their values while saving the name and continuing', async () => {
    mocks.save.mockResolvedValue({ ok: true })
    render(<BusinessSettings profile={profile} setup nextHref="/setup?step=data&app=chosen-app" />)
    expect(screen.getByLabelText('Адрес или филиал')).toHaveProperty('value', profile.location)
    expect(screen.getByLabelText('Телефон')).toHaveProperty('value', profile.phone)
    expect(screen.queryAllByText(/необязательно/)).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Сохранить и продолжить' })).toBeNull()
    fireEvent.change(screen.getByLabelText('Название для пользователей'), { target: { value: 'Новое название' } })
    fireEvent.submit(screen.getByLabelText('Название для пользователей').closest('form')!)
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/setup?step=data&app=chosen-app'))
    expect(mocks.save).toHaveBeenCalledWith({ ...profile, name: 'Новое название' })
  })
  it('continues only after the business profile is saved and preserves input after rejection', async () => {
    mocks.save.mockResolvedValueOnce({ ok: false, error: 'Не удалось сохранить бизнес' }).mockResolvedValueOnce({ ok: true })
    render(<BusinessSettings profile={profile} nextHref="/setup?step=data&app=app-salon" />)
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: 'Студия' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить и продолжить' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Не удалось сохранить бизнес')
    expect((screen.getByLabelText('Название компании') as HTMLInputElement).value).toBe('Студия')
    expect(mocks.push).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить и продолжить' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/setup?step=data&app=app-salon'))
    expect(mocks.save).toHaveBeenLastCalledWith({ ...profile, name: 'Студия' })
  })
  it('blocks a same-tab link when the user declines losing unsaved data', () => {
    const { visit } = renderSettings()
    expect(attemptUnload()).toBe(false)
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: 'Новый магазин' } })
    expect(attemptUnload()).toBe(true)
    fireEvent.click(screen.getByRole('link', { name: 'Загрузить файл' }))
    expect(screen.getByRole('dialog', { name: 'Несохранённые данные' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Остаться' }))
    expect(visit).not.toHaveBeenCalled()
    expect(mocks.push).not.toHaveBeenCalled()
    expect((screen.getByLabelText('Название компании') as HTMLInputElement).value).toBe('Новый магазин')
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('allows confirmed navigation without a second beforeunload warning', () => {
    renderSettings()
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: 'Новый магазин' } })
    fireEvent.click(screen.getByRole('link', { name: 'Загрузить файл' }))
    fireEvent.click(screen.getByRole('button', { name: 'Уйти без сохранения' }))
    expect(mocks.push).toHaveBeenCalledWith('/import')
    expect(attemptUnload()).toBe(false)
    expect(mocks.save).not.toHaveBeenCalled()
  })

  it('preserves entered values and the leave guard after a network failure', async () => {
    mocks.save.mockRejectedValue(new Error('offline'))
    renderSettings()
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: 'Новый магазин' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить данные компании' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Введённые данные остались в форме')
    expect((screen.getByLabelText('Название компании') as HTMLInputElement).value).toBe('Новый магазин')
    expect(attemptUnload()).toBe(true)
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it('shows a server rejection and keeps the unsaved fields', async () => {
    mocks.save.mockResolvedValue({ ok: false, error: 'Нет доступа к изменению компании' })
    renderSettings()
    fireEvent.change(screen.getByLabelText('Телефон компании (необязательно)'), { target: { value: '12345' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить данные компании' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Нет доступа к изменению компании')
    expect((screen.getByLabelText('Телефон компании (необязательно)') as HTMLInputElement).value).toBe('12345')
    expect(attemptUnload()).toBe(true)
    expect(mocks.refresh).not.toHaveBeenCalled()
  })

  it('clears dirty only after successful real save and refreshes from persisted data', async () => {
    mocks.save.mockResolvedValue({ ok: true })
    renderSettings()
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: '  Новый магазин  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить данные компании' }))
    await waitFor(() => expect(mocks.refresh).toHaveBeenCalledOnce())
    expect(mocks.save).toHaveBeenCalledExactlyOnceWith({ ...profile, name: 'Новый магазин' })
    expect((screen.getByLabelText('Название компании') as HTMLInputElement).value).toBe('Новый магазин')
    expect(screen.getByRole('status').textContent).toBe('Данные компании сохранены')
    expect(attemptUnload()).toBe(false)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Сохранить данные компании' }) as HTMLButtonElement).disabled).toBe(true))
  })

  it('does not replace a local dirty draft when refreshed server props arrive', () => {
    const { rerender } = render(<BusinessSettings profile={profile} />)
    fireEvent.change(screen.getByLabelText('Название компании'), { target: { value: 'Локальный черновик' } })
    rerender(<BusinessSettings profile={{ ...profile, name: 'Обновлено другим участником' }} />)
    expect((screen.getByLabelText('Название компании') as HTMLInputElement).value).toBe('Локальный черновик')
    expect(attemptUnload()).toBe(true)
  })

  it('read-only forms cannot save or install an unsaved-data guard', () => {
    const { visit } = renderSettings(false)
    const name = screen.getByLabelText('Название компании') as HTMLInputElement
    expect(name.disabled).toBe(true)
    fireEvent.change(name, { target: { value: 'Попытка изменения' } })
    fireEvent.submit(name.closest('form')!)
    fireEvent.click(screen.getByRole('link', { name: 'Загрузить файл' }))
    expect(screen.queryByRole('dialog', { name: 'Несохранённые данные' })).toBeNull()
    expect(visit).toHaveBeenCalledOnce()
    expect(attemptUnload()).toBe(false)
    expect(mocks.save).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Сохранить данные компании' })).toBeNull()
  })
})
