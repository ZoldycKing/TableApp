// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { FLOWER_DELIVERY_DEFAULT } from '@/lib/flower-delivery'
import { FlowerDeliveryEditor } from './flower-delivery-editor'
import { PublishedV2Context, type PublishedV2Transport } from './published-context'

const save = vi.fn()
vi.mock('@/app/flower-delivery-actions', () => ({ savePublishedFlowerDeliveryAction: (...args: unknown[]) => save(...args) }))
vi.mock('../prototype/icons', () => ({ ProtoIcon: () => null }))

afterEach(() => { cleanup(); save.mockReset() })

const app = { flower: { delivery: FLOWER_DELIVERY_DEFAULT } } as unknown as AppV2

function renderPublished() {
  const refresh = vi.fn()
  const transport = { slug: 'shop', revision: 'r1', refresh } as unknown as PublishedV2Transport
  render(<PublishedV2Context value={transport}><FlowerDeliveryEditor app={app} /></PublishedV2Context>)
  return { refresh }
}

describe('FlowerDeliveryEditor', () => {
  it('uses no native checkbox, time or number inputs', () => {
    renderPublished()
    const types = [...document.querySelectorAll('input')].map(input => input.type)
    expect(types.every(type => type === 'text')).toBe(true)
    // One enable switch + one optional capacity toggle per slot.
    expect(screen.getAllByRole('switch')).toHaveLength(FLOWER_DELIVERY_DEFAULT.slots.length * 2)
  })

  it('keeps weekday toggles on one line and saves edits', async () => {
    save.mockResolvedValue({ ok: true })
    const { refresh } = renderPublished()
    const first = screen.getByRole('group', { name: 'Интервал 1' })
    expect(within(first).getAllByRole('button', { name: /Интервал 1: / }).filter(button => button.hasAttribute('aria-pressed'))).toHaveLength(7)
    const saveButton = screen.getByRole('button', { name: 'Сохранить' }) as HTMLButtonElement
    expect(saveButton.disabled).toBe(true)
    fireEvent.change(within(first).getByLabelText('Интервал 1: цена'), { target: { value: '500' } })
    expect(saveButton.disabled).toBe(false)
    fireEvent.click(saveButton)
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))
    const [slug, config] = save.mock.calls[0]! as [string, typeof FLOWER_DELIVERY_DEFAULT]
    expect(slug).toBe('shop')
    expect(config.slots[0]!.price).toBe(500)
    await waitFor(() => expect(refresh).toHaveBeenCalled())
  })

  it('adds and removes intervals and blocks an inverted time range', () => {
    renderPublished()
    fireEvent.click(screen.getByRole('button', { name: /Добавить интервал/ }))
    expect(screen.getAllByRole('group', { name: /^Интервал \d+$/ })).toHaveLength(FLOWER_DELIVERY_DEFAULT.slots.length + 1)
    fireEvent.click(screen.getByRole('button', { name: 'Интервал 6: удалить' }))
    expect(screen.getAllByRole('group', { name: /^Интервал \d+$/ })).toHaveLength(FLOWER_DELIVERY_DEFAULT.slots.length)
    const first = screen.getByRole('group', { name: 'Интервал 1' })
    fireEvent.change(within(first).getByLabelText('Интервал 1: с'), { target: { value: '23:00' } })
    expect((screen.getByRole('button', { name: 'Сохранить' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByRole('alert').textContent).toContain('«До» должно быть позже «С»')
  })
})
