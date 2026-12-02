// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { NewRecordPanel } from './new-record-panel'

vi.mock('@/components/file-upload', () => ({ FileUpload: () => null }))

const name = {
  id: 'name',
  tableId: 't',
  name: 'Название',
  type: 'text',
  options: normalizeFieldOptions('text', {}),
  description: null,
  position: 'a0',
} as Field

afterEach(() => cleanup())

describe('NewRecordPanel', () => {
  it('renders the create form and saves entered values', async () => {
    const onSave = vi.fn(async () => true)
    const onCancel = vi.fn()
    const view = render(
      <NewRecordPanel open fields={[name]} onSave={onSave} onCancel={onCancel} />,
    )
    expect(view.getByRole('dialog', { name: 'Новая запись' })).toBeTruthy()
    fireEvent.change(view.getByLabelText('Название'), { target: { value: 'Новый клиент' } })
    fireEvent.click(view.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ name: 'Новый клиент' }))
  })

  it('closes on Escape without saving', () => {
    const onSave = vi.fn(async () => true)
    const onCancel = vi.fn()
    render(<NewRecordPanel open fields={[name]} onSave={onSave} onCancel={onCancel} />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalled()
    expect(onSave).not.toHaveBeenCalled()
  })

  it('opens in edit mode with seeded values', async () => {
    const onSave = vi.fn(async () => true)
    const view = render(
      <NewRecordPanel
        open
        mode="edit"
        initialData={{ name: 'Существующая' }}
        fields={[name]}
        onSave={onSave}
        onCancel={() => {}}
      />,
    )
    expect(view.getByRole('dialog', { name: 'Запись' })).toBeTruthy()
    expect((view.getByLabelText('Название') as HTMLInputElement).value).toBe('Существующая')
    fireEvent.click(view.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ name: 'Существующая' }))
  })
})
