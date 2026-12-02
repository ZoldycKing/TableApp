/** Inclusive range of row ids between two anchors in display order. */
export function rowIdsInRange(orderedIds: readonly string[], fromId: string, toId: string): string[] {
  const from = orderedIds.indexOf(fromId)
  const to = orderedIds.indexOf(toId)
  if (from < 0 || to < 0) return fromId === toId ? [fromId] : []
  const start = Math.min(from, to)
  const end = Math.max(from, to)
  return orderedIds.slice(start, end + 1)
}

/** Toggle one id, or replace selection with a Shift-range from the last anchor. */
export function nextRowSelection(
  current: ReadonlySet<string>,
  orderedIds: readonly string[],
  targetId: string,
  options: { shift?: boolean; anchorId?: string | null; force?: boolean } = {},
): { selected: Set<string>; anchorId: string } {
  const { shift = false, anchorId = null, force } = options
  if (shift && anchorId && orderedIds.includes(anchorId)) {
    return { selected: new Set(rowIdsInRange(orderedIds, anchorId, targetId)), anchorId }
  }
  const selected = new Set(current)
  const shouldSelect = force ?? !selected.has(targetId)
  if (shouldSelect) selected.add(targetId)
  else selected.delete(targetId)
  return { selected, anchorId: targetId }
}

export function selectAllRows(orderedIds: readonly string[], select: boolean): Set<string> {
  return select ? new Set(orderedIds) : new Set()
}

export function selectionState(selected: ReadonlySet<string>, orderedIds: readonly string[]): 'none' | 'some' | 'all' {
  if (!orderedIds.length || selected.size === 0) return 'none'
  const count = orderedIds.reduce((total, id) => total + (selected.has(id) ? 1 : 0), 0)
  if (count === 0) return 'none'
  if (count === orderedIds.length) return 'all'
  return 'some'
}
