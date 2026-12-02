// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeFieldOptions, type Field } from '@tableapp/schema'
import { CellEditor } from './cell-editor'
const field: Field = { id: 'date', tableId: 'table', name: 'Date', type: 'datetime', description: null, position: 'a1',
  options: normalizeFieldOptions('datetime', { timeZone: 'America/New_York' }) as Extract<Field, { type: 'datetime' }>['options'] }
afterEach(cleanup)
describe('datetime editing uses the configured field zone', () => {
  it('does not shift a timestamp when it is opened and committed unchanged', () => {
    const commit = vi.fn(), instant = '2026-03-14T02:30:00.000Z'
    const { container, getAllByLabelText, getByLabelText } = render(<CellEditor field={field} value={instant} onCommit={commit} onCancel={() => {}} />)
    const dateInput = getAllByLabelText('Date').find((el): el is HTMLInputElement => el instanceof HTMLInputElement)!
    expect(dateInput.value).toBe('13.03.2026')
    const timeField = getByLabelText('Время') as HTMLInputElement
    expect(timeField.value).toBe('22:30')
    const panel = container.querySelector('[tabindex="-1"]')!
    fireEvent.keyDown(panel, { key: 'Enter' })
    expect(commit).toHaveBeenCalledWith(instant, 'below')
  })
})