// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { Field } from '@tableapp/schema'
import { MobileRowCards } from './mobile-row-cards'

const title = {
  id: 'f1',
  tableId: 't',
  name: 'Клиент',
  description: null,
  position: 'a0',
  type: 'text',
  options: {},
} as Field

const status = {
  id: 'f2',
  tableId: 't',
  name: 'Статус',
  description: null,
  position: 'a1',
  type: 'single_select',
  options: { choices: [{ id: 'new', name: 'Новая', color: 'blue' }] },
} as Field

const rows = [
  { id: 'r1', position: 'a0', data: { f1: 'ООО Тест', f2: 'new' } },
  { id: 'r2', position: 'a1', data: { f1: 'ИП Петрова', f2: null } },
]

describe('MobileRowCards', () => {
  it('opens a row on tap and selects via checkbox', () => {
    const onOpen = vi.fn()
    const onChecked = vi.fn()
    const { rerender } = render(
      <MobileRowCards
        rows={rows}
        titleField={title}
        detailFields={[status]}
        checkedRowIds={new Set()}
        onOpenRow={onOpen}
        onCheckedRowsChange={onChecked}
      />,
    )

    fireEvent.pointerUp(screen.getByRole('article', { name: 'ООО Тест' }))
    expect(onOpen).toHaveBeenCalledWith('r1')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Выбрать строку 1' }))
    expect(onChecked).toHaveBeenCalled()
    const next = onChecked.mock.calls.at(-1)?.[0] as Set<string>
    expect([...next]).toEqual(['r1'])

    rerender(
      <MobileRowCards
        rows={rows}
        titleField={title}
        detailFields={[status]}
        checkedRowIds={new Set(['r1'])}
        onOpenRow={onOpen}
        onCheckedRowsChange={onChecked}
      />,
    )
    onOpen.mockClear()
    fireEvent.pointerUp(screen.getByRole('article', { name: 'ИП Петрова' }))
    expect(onOpen).not.toHaveBeenCalled()
    expect(onChecked).toHaveBeenCalled()
  })
})
