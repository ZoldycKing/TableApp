// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppMarkPicker } from './app-mark-picker'

afterEach(cleanup)

describe('AppMarkPicker', () => {
  it('показывает текущий выбор и автоподбор', () => {
    render(<AppMarkPicker value={null} name="Кофейня" onChange={() => {}} />)
    expect(screen.getByText('Авто: Кафе')).toBeTruthy()
  })

  it('выбор в сетке сохраняет знак и закрывает окно', () => {
    const onChange = vi.fn()
    render(<AppMarkPicker value={null} name="Кофейня" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Значок приложения' }))
    const dialog = screen.getByRole('dialog', { name: 'Значок приложения' })
    const grid = within(dialog)
    expect(grid.getByRole('button', { name: 'Автоматически: Кафе' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(grid.getByRole('button', { name: 'Стоматология' }))
    expect(onChange).toHaveBeenCalledWith('dental')
    expect(screen.queryByRole('dialog', { name: 'Значок приложения' })).toBeNull()
  })

  it('«Автоматически» сохраняет null, а «Первая буква» — letter', () => {
    const onChange = vi.fn()
    render(<AppMarkPicker value="shop" name="Магазин" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Значок приложения' }))
    const dialog = screen.getByRole('dialog', { name: 'Значок приложения' })
    expect(within(dialog).getByRole('button', { name: 'Магазин' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Автоматически: Магазин' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
    fireEvent.click(screen.getByRole('button', { name: 'Значок приложения' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Значок приложения' })).getByRole('button', { name: 'Первая буква' }))
    expect(onChange).toHaveBeenLastCalledWith('letter')
  })

  it('поиск фильтрует сетку значков', () => {
    render(<AppMarkPicker value={null} name="Кофейня" onChange={() => {}} />)
    fireEvent.click(screen.getByRole('button', { name: 'Значок приложения' }))
    const dialog = screen.getByRole('dialog', { name: 'Значок приложения' })
    fireEvent.change(within(dialog).getByPlaceholderText('Найти значок'), { target: { value: 'стомат' } })
    expect(within(dialog).getByRole('button', { name: 'Стоматология' })).toBeTruthy()
    expect(within(dialog).queryByRole('button', { name: 'Кафе' })).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Автоматически: Кафе' })).toBeTruthy()
  })
})
