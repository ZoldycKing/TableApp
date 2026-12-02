import { describe, expect, it } from 'vitest'
import { snapshotDeletedRow } from './table-editor-values'
import { ruPlural } from '@/components/ui/format'

describe('bulk row delete snapshots', () => {
  const rows = [
    { id: 'r1', position: 'a0', data: { name: 'A' }, version: 1 },
    { id: 'r2', position: 'a1', data: { name: 'B' }, version: 2 },
    { id: 'r3', position: 'a2', data: { name: 'C' }, version: 3 },
  ]

  it('captures ordered snapshots so undo can restore each row', () => {
    const snaps = ['r1', 'r3'].map(id => snapshotDeletedRow(rows, id))
    expect(snaps[0]).toMatchObject({ id: 'r1', afterRowId: undefined, data: { name: 'A' } })
    expect(snaps[1]).toMatchObject({ id: 'r3', afterRowId: 'r2', data: { name: 'C' } })
    const message = snaps.length === 1
      ? 'Строка удалена'
      : `Удалено ${snaps.length} ${ruPlural(snaps.length, 'строка', 'строки', 'строк')}`
    expect(message).toBe('Удалено 2 строки')
  })
})
