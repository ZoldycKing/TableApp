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

  it('opens in edit mode with the first-field title and a close icon', async () => {
    const onSave = vi.fn(async () => true)
    const onDelete = vi.fn()
    const view = render(
      <NewRecordPanel
        open
        mode="edit"
        initialData={{ name: 'ООО «Ромашка»' }}
        fields={[name]}
        onSave={onSave}
        onCancel={() => {}}
        onDelete={onDelete}
      />,
    )
    expect(view.getByRole('dialog', { name: 'ООО «Ромашка»' })).toBeTruthy()
    expect(view.getByRole('button', { name: 'Закрыть' })).toBeTruthy()
    expect(view.queryByText('Заполните поля и сохраните')).toBeNull()
    expect((view.getByLabelText('Название') as HTMLInputElement).value).toBe('ООО «Ромашка»')
    fireEvent.click(view.getByRole('button', { name: 'Удалить' }))
    expect(onDelete).toHaveBeenCalled()
    fireEvent.click(view.getByRole('button', { name: 'Сохранить' }))
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ name: 'ООО «Ромашка»' }))
  })

  it('uses the field name as the checkbox label without a separate heading', () => {
    const paid = {
      id: 'paid',
      tableId: 't',
      name: 'Оплачено',
      type: 'checkbox',
      options: normalizeFieldOptions('checkbox', {}),
      description: null,
      position: 'a0',
    } as Field
    const view = render(
      <NewRecordPanel open fields={[paid]} onSave={async () => true} onCancel={() => {}} />,
    )
    expect(view.getByRole('checkbox', { name: 'Оплачено' })).toBeTruthy()
    expect(view.queryByText('Нет')).toBeNull()
  })

  it('shows currency amounts grouped with a ₽ suffix', () => {
    const amount = {
      id: 'amount',
      tableId: 't',
      name: 'Сумма',
      type: 'number',
      options: normalizeFieldOptions('number', { format: 'currency' }),
      description: null,
      position: 'a0',
    } as Field
    const view = render(
      <NewRecordPanel
        open
        mode="edit"
        initialData={{ amount: 1250000.5 }}
        fields={[amount]}
        onSave={async () => true}
        onCancel={() => {}}
      />,
    )
    expect((view.getByLabelText('Сумма') as HTMLInputElement).value).toBe('1 250 000,50')
    expect(view.getByText('₽')).toBeTruthy()
  })
})
