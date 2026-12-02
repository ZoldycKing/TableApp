// @vitest-environment jsdom
import type { ReactElement } from 'react'
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { ToastProvider } from '@/components/ui'
import { SpreadsheetGrid } from './spreadsheet-grid'

vi.mock('@/components/file-upload', () => ({ AttachmentPreview: () => null, FileUpload: () => null }))

const name = { id: 'name', tableId: 't', name: 'Название', type: 'text', options: normalizeFieldOptions('text', {}), description: null, position: 'a0' } as Field
const status = {
  id: 'status', tableId: 't', name: 'Статус', type: 'single_select',
  options: normalizeFieldOptions('single_select', { choices: [{ id: 'new', name: 'Новая', color: 'red' }, { id: 'done', name: 'Готово', color: 'green' }] }),
  description: null, position: 'a1',
} as Field
const rows = [
  { id: 'r1', position: 'a0', data: { name: 'Первый', status: 'new' } },
  { id: 'r2', position: 'a1', data: { name: 'Второй', status: 'done' } },
  { id: 'r3', position: 'a2', data: { name: 'Третий', status: 'new' } },
]
const base = {
  fields: [name, status],
  groups: [{ key: '', value: null, rows }],
  isGrouped: false,
  onSetCell: vi.fn(async () => ({ ok: true as const })),
  onAddRow: vi.fn(),
  onDeleteRow: vi.fn(),
  onRenameField: vi.fn(),
}

const mount = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>)
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('spreadsheet row selection and column menu', () => {
  it('selects a Shift-click range of rows via checkboxes', () => {
    const onChecked = vi.fn()
    const view = mount(<SpreadsheetGrid {...base} checkedRowIds={new Set()} onCheckedRowsChange={onChecked} />)
    fireEvent.click(view.getByRole('checkbox', { name: 'Выбрать строку 1' }))
    expect(onChecked).toHaveBeenLastCalledWith(new Set(['r1']))
    const next = onChecked.mock.calls.at(-1)![0] as Set<string>
    view.rerender(<ToastProvider><SpreadsheetGrid {...base} checkedRowIds={next} onCheckedRowsChange={onChecked} /></ToastProvider>)
    fireEvent.click(view.getByRole('checkbox', { name: 'Выбрать строку 3' }), { shiftKey: true })
    expect([...((onChecked.mock.calls.at(-1)![0] as Set<string>))]).toEqual(['r1', 'r2', 'r3'])
  })

  it('sorts from the column header menu', async () => {
    const onSort = vi.fn()
    const view = mount(<SpreadsheetGrid {...base} onEditField={() => {}} onColumnSort={onSort} />)
    fireEvent.click(view.getByRole('button', { name: /Название/ }))
    fireEvent.click(await view.findByRole('menuitem', { name: 'Сортировать по возрастанию' }))
    expect(onSort).toHaveBeenCalledWith('name', 'asc')
  })

  it('opens a record from the first cell without an expand icon', () => {
    const open = vi.fn()
    const view = mount(<SpreadsheetGrid {...base} onOpenRow={open} />)
    expect(view.queryByRole('button', { name: /Открыть запись 1/ })).toBeNull()
    fireEvent.click(view.getAllByRole('button', { name: 'Открыть запись' })[0]!)
    expect(open).toHaveBeenCalledWith('r1')
  })
})

describe('bulk delete undo wiring', () => {
  it('clears row checks on Escape via onCheckedRowsChange', () => {
    const onChecked = vi.fn()
    const view = mount(<SpreadsheetGrid {...base} checkedRowIds={new Set(['r1', 'r3'])} onCheckedRowsChange={onChecked} />)
    fireEvent.keyDown(view.getByRole('grid'), { key: 'Escape' })
    expect(onChecked).toHaveBeenCalledWith(new Set())
  })
})
