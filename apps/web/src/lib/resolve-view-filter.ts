import type { FilterCondition, FilterGroup, ViewConfig } from '@tableapp/schema'
import { CURRENT_USER_FILTER, type ViewViewer } from '@tableapp/schema'

function resolveCondition(condition: FilterCondition, viewer: ViewViewer | null): FilterCondition {
  if (!viewer) return condition
  if (condition.value === CURRENT_USER_FILTER) {
    return { ...condition, value: viewer.email }
  }
  if (Array.isArray(condition.value) && condition.value.includes(CURRENT_USER_FILTER)) {
    return {
      ...condition,
      value: condition.value.map(item => (item === CURRENT_USER_FILTER ? viewer.id : item)),
    }
  }
  return condition
}

function resolveGroup(group: FilterGroup, viewer: ViewViewer | null): FilterGroup {
  return {
    ...group,
    conditions: group.conditions.map(node =>
      'conjunction' in node ? resolveGroup(node, viewer) : resolveCondition(node, viewer),
    ),
  }
}

/** Rewrite `__current_user__` sentinels before evalFilter. */
export function resolveViewConfig(config: ViewConfig, viewer: ViewViewer | null): ViewConfig {
  if (!viewer || !config.filter) return config
  return { ...config, filter: resolveGroup(config.filter, viewer) }
}
