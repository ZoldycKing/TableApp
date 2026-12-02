import type { Field, GroupBy, ViewConfig } from '@tableapp/schema'
import { byPosition } from '@tableapp/schema'
import { visibleFields } from './apply-view'

/** Mobile layout preference for the grid mode (<768). */
export type MobileGridLayout = 'cards' | 'table'

const MOBILE_LAYOUT_KEY = 'tableapp:mobile-grid-layout'

export function mobileLayoutStorageKey(tableId: string): string {
  return `${MOBILE_LAYOUT_KEY}:${tableId}`
}

export function readMobileGridLayout(tableId: string): MobileGridLayout {
  if (typeof window === 'undefined') return 'cards'
  try {
    const raw = window.localStorage.getItem(mobileLayoutStorageKey(tableId))
    if (raw === 'table' || raw === 'cards') return raw
  } catch {
    /* storage optional */
  }
  return 'cards'
}

export function writeMobileGridLayout(tableId: string, layout: MobileGridLayout): void {
  try {
    window.localStorage.setItem(mobileLayoutStorageKey(tableId), layout)
  } catch {
    /* storage optional */
  }
}

type ViewBadgeInput = {
  hiddenFieldIds: readonly string[]
  groupBy: readonly unknown[]
  rowHeight?: string
  /** Narrow viewport only; default is cards — do not badge for that alone. */
  mobileLayout?: MobileGridLayout
  showMobileLayout?: boolean
}

/**
 * Badge on «Вид» for non-default settings: hidden fields, grouping,
 * non-default density, or mobile layout switched to table.
 * Cards on mobile is the default and must not light the badge.
 */
export function viewSettingsActive(input: ViewBadgeInput): boolean {
  if (input.hiddenFieldIds.length > 0) return true
  if (input.groupBy.length > 0) return true
  if (input.rowHeight && densityFromRowHeight(input.rowHeight) !== 'compact') return true
  if (input.showMobileLayout && input.mobileLayout === 'table') return true
  return false
}

/** All fields in view order (including hidden) for the View → Fields list. */
export function orderedViewFields(fields: readonly Field[], fieldOrder: readonly string[]): Field[] {
  const order = new Map(fieldOrder.map((id, index) => [id, index]))
  return [...fields].sort((a, b) => {
    const ai = order.get(a.id)
    const bi = order.get(b.id)
    if (ai !== undefined && bi !== undefined) return ai - bi
    if (ai !== undefined) return -1
    if (bi !== undefined) return 1
    return byPosition(a, b)
  })
}

export function toggleHiddenField(hiddenFieldIds: readonly string[], fieldId: string, visible: boolean): string[] {
  const next = new Set(hiddenFieldIds)
  if (visible) next.delete(fieldId)
  else next.add(fieldId)
  return [...next]
}

/** Move a field in fieldOrder; seeds order from current fields when empty. */
export function moveFieldInOrder(
  fields: readonly Field[],
  fieldOrder: readonly string[],
  fieldId: string,
  toIndex: number,
): string[] {
  const ordered = orderedViewFields(fields, fieldOrder).map(field => field.id)
  const from = ordered.indexOf(fieldId)
  if (from < 0) return ordered
  const clamped = Math.max(0, Math.min(toIndex, ordered.length - 1))
  if (from === clamped) return ordered
  const next = [...ordered]
  next.splice(from, 1)
  next.splice(clamped, 0, fieldId)
  return next
}

const DETAIL_LIMIT = 4

/**
 * Card body fields: visible fields after the title (first visible), capped.
 * Prefer status / money / date / assignee when present in the ordered list.
 */
export function mobileCardDetailFields(
  fields: readonly Field[],
  config: ViewConfig,
  titleFieldId?: string | null,
): Field[] {
  const shown = visibleFields(fields, config)
  const titleId = titleFieldId && shown.some(field => field.id === titleFieldId)
    ? titleFieldId
    : shown[0]?.id
  const rest = shown.filter(field => field.id !== titleId)
  if (rest.length <= DETAIL_LIMIT) return rest

  // Prefer status/money/date/assignee-like fields over phone/notes when picking 4.
  const rank = (field: Field): number => {
    if (field.type === 'single_select' || field.type === 'multi_select') return 0
    if (field.type === 'number') return 1
    if (field.type === 'date' || field.type === 'datetime') return 2
    if (field.type === 'member' || field.type === 'created_by' || field.type === 'updated_by' || field.type === 'email') return 3
    if (field.type === 'phone') return 5
    return 4
  }
  const ranked = [...rest].sort((a, b) => {
    const diff = rank(a) - rank(b)
    if (diff !== 0) return diff
    return rest.indexOf(a) - rest.indexOf(b)
  })
  return ranked.slice(0, DETAIL_LIMIT)
}

export function mobileCardTitleField(
  fields: readonly Field[],
  config: ViewConfig,
  primaryFieldId?: string | null,
): Field | undefined {
  const shown = visibleFields(fields, config)
  if (primaryFieldId) {
    const primary = shown.find(field => field.id === primaryFieldId)
    if (primary) return primary
  }
  return shown[0]
}

export type RowDensity = 'compact' | 'regular'

export function densityFromRowHeight(rowHeight: string | undefined): RowDensity {
  return rowHeight === 'medium' || rowHeight === 'tall' || rowHeight === 'extra' ? 'regular' : 'compact'
}

export function rowHeightFromDensity(density: RowDensity): 'short' | 'medium' {
  return density === 'regular' ? 'medium' : 'short'
}

export function groupByOptions(fields: readonly Field[]): Field[] {
  const groupable = new Set([
    'single_select', 'multi_select', 'checkbox', 'text', 'email', 'phone',
    'member', 'created_by', 'updated_by', 'number', 'date',
  ])
  return fields.filter(field => groupable.has(field.type))
}

export function setSingleGroupBy(fields: readonly Field[], fieldId: string): GroupBy[] {
  if (!fieldId) return []
  if (!groupByOptions(fields).some(field => field.id === fieldId)) return []
  return [{ fieldId, direction: 'asc' }]
}
