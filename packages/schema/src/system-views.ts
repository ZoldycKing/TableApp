import type { Field } from './fields'
import type { ViewConfig } from './views'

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

/** Defaults for a new row so it stays visible under the active view filter. */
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
