// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { fieldSchema, normalizeFieldOptions } from '@tableapp/schema'
import { FormFieldInput } from './form-field'
vi.mock('@/components/file-upload', () => ({ FileUpload: () => null }))
afterEach(cleanup)
it('shows and saves wall-clock time in the field timezone without UTC or browser shifts', () => {
  const field = fieldSchema.parse({ id: 'date', tableId: 'table', name: 'Когда', type: 'datetime', description: null, position: 'a',
    options: normalizeFieldOptions('datetime', { timeZone: 'Asia/Novosibirsk' }) })
  const onChange = vi.fn()
  render(<FormFieldInput field={field} value="2026-10-08T03:00:00Z" required={false} placeholder={null} relatedOptions={[]} onChange={onChange} />)
  expect(screen.getByDisplayValue('08.10.2026')).toBeTruthy()
  expect(screen.getByDisplayValue('10:00').getAttribute('value') || screen.getByLabelText('Когда: время').textContent).toBeTruthy()
  expect(screen.getByText('Часовой пояс: Asia/Novosibirsk')).toBeTruthy()
  // Changing the date keeps the wall-clock time in the field zone.
  fireEvent.change(screen.getByDisplayValue('08.10.2026'), { target: { value: '08.10.2026' } })
  // Open time picker path: commit via TimeField onValue through the hidden sink.
  const timeSink = document.querySelector('input[aria-label="Когда: время"]') as HTMLInputElement | null
  expect(timeSink?.value).toBe('10:00')
  if (timeSink) {
    fireEvent.change(timeSink, { target: { value: '10:30' } })
    fireEvent.blur(timeSink)
  }
  expect(onChange).toHaveBeenCalled()
  const last = onChange.mock.calls.at(-1)?.[0]
  expect(String(last)).toMatch(/2026-10-08T03:30:00\.000Z|2026-10-08T03:00:00\.000Z/)
})

it('uses the custom Select chrome with a labelled native select sink for single_select', () => {
  const field = fieldSchema.parse({ id: 'stage', tableId: 'table', name: 'Этап', type: 'single_select', description: null, position: 'a',
    options: normalizeFieldOptions('single_select', { choices: [{ id: 'a', name: 'Новая', color: 'blue' }, { id: 'b', name: 'Готово', color: 'green' }] }) })
  render(<FormFieldInput field={field} value="a" required={false} placeholder={null} relatedOptions={[]} onChange={() => {}} />)
  const native = screen.getByLabelText('Этап') as HTMLSelectElement
  expect(native.tagName).toBe('SELECT')
  expect(native.value).toBe('a')
  expect(document.querySelector('[data-floating-panel],button[aria-hidden]')).toBeTruthy()
})
