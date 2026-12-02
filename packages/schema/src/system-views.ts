import type { Field } from './fields'
import { newId } from './ids'
import { positionBetween } from './position'
import { defaultViewConfig, type View, type ViewConfig, type ViewSystemKey } from './views'

/** Sentinel in saved filters: resolved to the signed-in user when applying a view. */
export const CURRENT_USER_FILTER = '__current_user__'

export type ViewViewer = { id: string; email: string }

/** Prefer member, else email used as assignee (demo «Ответственный»). */
export function assigneeField(fields: readonly Field[]): Field | undefined {
  return fields.find(field => field.type === 'member')
    ?? fields.find(field => field.type === 'email' && /ответствен|assignee|owner|responsible/i.test(field.name))
    ?? fields.find(field => field.type === 'email')
}

export function paidCheckboxField(fields: readonly Field[]): Field | undefined {
  return fields.find(field => field.type === 'checkbox' && /оплач|paid|pay/i.test(field.name))
    ?? fields.find(field => field.type === 'checkbox')
}

export function systemViewName(key: ViewSystemKey): string {
  if (key === 'all') return 'Все'
  if (key === 'mine') return 'Мои'
  return 'Неоплаченные'
}

export function systemViewConfig(key: ViewSystemKey, fields: readonly Field[], filterId = newId('filter')): ViewConfig {
  const base = defaultViewConfig('grid', filterId)
  if (key === 'all') return base
  if (key === 'mine') {
    const field = assigneeField(fields)
    if (!field) return base
    const op = field.type === 'member' ? 'has_any_of' as const : 'is' as const
    const value = field.type === 'member' ? [CURRENT_USER_FILTER] : CURRENT_USER_FILTER
    return {
      ...base,
      filter: {
        id: filterId,
        conjunction: 'and',
        conditions: [{ id: newId('filter'), fieldId: field.id, op, value }],
      },
    }
  }
  const paid = paidCheckboxField(fields)
  if (!paid) return base
  return {
    ...base,
    filter: {
      id: filterId,
      conjunction: 'and',
      conditions: [{ id: newId('filter'), fieldId: paid.id, op: 'is', value: false }],
    },
  }
}

/** Defaults for a new row so it stays visible under the active system/custom filter. */
export function draftDefaultsFromView(
  fields: readonly Field[],
  config: ViewConfig,
  viewer: ViewViewer | null,
): Record<string, unknown> {
  const data: Record<string, unknown> = Object.fromEntries(
    fields.filter(field => field.type === 'checkbox').map(field => [field.id, false]),
  )
  const conditions = config.filter?.conditions ?? []
  for (const node of conditions) {
    if (!('fieldId' in node)) continue
    const field = fields.find(item => item.id === node.fieldId)
    if (!field || field.type === 'formula' || field.type === 'lookup' || field.type === 'rollup' || field.type === 'count') continue
    if (node.op === 'is' && node.value === CURRENT_USER_FILTER && field.type === 'email' && viewer?.email) {
      data[field.id] = viewer.email
      continue
    }
    if (node.op === 'has_any_of' && Array.isArray(node.value) && node.value.includes(CURRENT_USER_FILTER) && field.type === 'member' && viewer?.id) {
      data[field.id] = [viewer.id]
      continue
    }
    if (node.op === 'is' && field.type === 'checkbox' && typeof node.value === 'boolean') {
      data[field.id] = node.value
      continue
    }
    if (node.op === 'is' && (field.type === 'text' || field.type === 'email' || field.type === 'phone' || field.type === 'url' || field.type === 'single_select') && typeof node.value === 'string' && node.value !== CURRENT_USER_FILTER) {
      data[field.id] = node.value
    }
  }
  return data
}

export function desiredSystemKeys(fields: readonly Field[]): ViewSystemKey[] {
  const keys: ViewSystemKey[] = ['all']
  if (assigneeField(fields)) keys.push('mine')
  if (paidCheckboxField(fields)) keys.push('unpaid')
  return keys
}

/** Next positions after existing views for newly inserted system tabs. */
export function planSystemViewInserts(
  tableId: string,
  fields: readonly Field[],
  existing: readonly View[],
): Array<{ id: string; tableId: string; name: string; type: 'grid'; systemKey: ViewSystemKey; config: ViewConfig; position: string }> {
  const have = new Set(existing.map(view => view.systemKey).filter(Boolean))
  let last = existing.length ? existing[existing.length - 1]!.position : null
  const out: Array<{ id: string; tableId: string; name: string; type: 'grid'; systemKey: ViewSystemKey; config: ViewConfig; position: string }> = []
  for (const key of desiredSystemKeys(fields)) {
    if (have.has(key)) continue
    // Promote a lone untitled grid view to «Все» instead of duplicating.
    if (key === 'all') {
      const candidate = existing.find(view => !view.systemKey && view.type === 'grid')
      if (candidate && existing.filter(view => view.type === 'grid').length === 1) continue
    }
    const position = positionBetween(last, null)
    last = position
    out.push({
      id: newId('view'),
      tableId,
      name: systemViewName(key),
      type: 'grid',
      systemKey: key,
      config: systemViewConfig(key, fields),
      position,
    })
  }
  return out
}
