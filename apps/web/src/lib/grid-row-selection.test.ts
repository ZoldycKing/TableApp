import { describe, expect, it } from 'vitest'
import { nextRowSelection, rowIdsInRange, selectAllRows, selectionState } from './grid-row-selection'

const ids = ['a', 'b', 'c', 'd', 'e']

describe('grid-row-selection', () => {
  it('builds an inclusive Shift range in either direction', () => {
    expect(rowIdsInRange(ids, 'b', 'd')).toEqual(['b', 'c', 'd'])
    expect(rowIdsInRange(ids, 'd', 'b')).toEqual(['b', 'c', 'd'])
  })

  it('toggles a single row without Shift', () => {
    const first = nextRowSelection(new Set(), ids, 'b')
    expect([...first.selected]).toEqual(['b'])
    const second = nextRowSelection(first.selected, ids, 'b')
    expect([...second.selected]).toEqual([])
  })

  it('replaces selection with a Shift range from the anchor', () => {
    const seeded = nextRowSelection(new Set(['a']), ids, 'b')
    const ranged = nextRowSelection(seeded.selected, ids, 'd', { shift: true, anchorId: seeded.anchorId })
    expect([...ranged.selected]).toEqual(['b', 'c', 'd'])
  })

  it('selects and clears all rows', () => {
    expect([...selectAllRows(ids, true)]).toEqual(ids)
    expect(selectAllRows(ids, false).size).toBe(0)
    expect(selectionState(new Set(['b', 'c']), ids)).toBe('some')
    expect(selectionState(new Set(ids), ids)).toBe('all')
  })
})
