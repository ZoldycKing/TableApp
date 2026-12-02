import { describe, expect, it } from 'vitest'
import { parseFlowerWriteoff } from './flower-writeoff-shared'

const flower = {
  movementDateFieldId: 'date',
  movementItemFieldId: 'item',
  movementQtyFieldId: 'qty',
  movementReasonFieldId: 'reason',
  movementNoteFieldId: 'note',
  reasonWilted: 'wilted',
  reasonDefect: 'defect',
  reasonDisplay: 'display',
  reasonOther: 'other',
} as const

describe('parseFlowerWriteoff', () => {
  it('accepts chip labels and choice ids', () => {
    expect(parseFlowerWriteoff({
      date: '2026-11-24',
      item: ['item_1'],
      qty: 3,
      reason: 'Увял',
      note: '',
    }, flower as never)).toMatchObject({
      itemId: 'item_1',
      qty: 3,
      reason: 'Увял',
      date: '2026-11-24',
    })
    expect(parseFlowerWriteoff({
      date: '24.11.2026',
      item: ['item_1'],
      qty: 1,
      reason: 'wilted',
      note: '',
    }, flower as never).reason).toBe('Увял')
  })

  it('requires a comment for «Прочее» and rejects oversize qty text', () => {
    expect(() => parseFlowerWriteoff({
      date: '2026-11-24',
      item: ['item_1'],
      qty: 1,
      reason: 'Прочее',
      note: '',
    }, flower as never)).toThrow(/комментарий/i)
    expect(parseFlowerWriteoff({
      date: '2026-11-24',
      item: ['item_1'],
      qty: 2,
      reason: 'other',
      note: 'Витрина перестояла',
    }, flower as never)).toMatchObject({ reason: 'Прочее', note: 'Витрина перестояла', qty: 2 })
  })
})
