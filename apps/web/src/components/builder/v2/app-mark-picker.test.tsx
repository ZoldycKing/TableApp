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
    fireEvent.click(screen.getByRole('button', { name: 'Изменить' }))
    const dialog = screen.getByRole('dialog', { name: 'Значок приложения' })
    const grid = within(dialog)
    expect(grid.getByRole('button', { name: 'Авто' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(grid.getByRole('button', { name: 'Стоматология' }))
    expect(onChange).toHaveBeenCalledWith('dental')
    expect(screen.queryByRole('dialog', { name: 'Значок приложения' })).toBeNull()
  })

  it('«Авто» сохраняет null, а «Первая буква» — letter', () => {
    const onChange = vi.fn()
    render(<AppMarkPicker value="shop" name="Магазин" onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Изменить' }))
    const dialog = screen.getByRole('dialog', { name: 'Значок приложения' })
    expect(within(dialog).getByRole('button', { name: 'Магазин' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Авто' }))
    expect(onChange).toHaveBeenLastCalledWith(null)
    fireEvent.click(screen.getByRole('button', { name: 'Изменить' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Значок приложения' })).getByRole('button', { name: 'Первая буква' }))
    expect(onChange).toHaveBeenLastCalledWith('letter')
  })
})
