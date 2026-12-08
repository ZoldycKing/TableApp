import type { AppV2, AppV2Audience } from '@tableapp/schema/app-v2'
import { builderV2ClientCabinetNavIds, builderV2FlowerClientSurface } from './appearance'

export type BuilderScreenGroup = 'team' | 'client'

/** Roles that mean “client cabinet”, not team workspace. */
function clientRoleIds(app: Pick<AppV2, 'roles'>): Set<string> {
  return new Set(
    app.roles
      .filter(role => role.id === 'client' || /клиент/i.test(role.name) || /client/i.test(role.id))
      .map(role => role.id),
  )
}

/**
 * Derive Команда vs Клиенты from screen audience / known client surfaces.
 * Prefer data over hardcoded screen names.
 */
export function builderScreenGroup(
  screen: AppV2['screens'][number],
  app: AppV2,
): BuilderScreenGroup {
  if (builderV2FlowerClientSurface(app, screen.id)) return 'client'
  if (builderV2ClientCabinetNavIds(app).has(screen.id)) return 'client'
  const audience = screen.audience
  if (audience.kind === 'public') return 'client'
  const clients = clientRoleIds(app)
  if (!clients.size) return 'team'
  const roles = audience.roleIds
  if (roles.length > 0 && roles.every(id => clients.has(id))) return 'client'
  return 'team'
}

export function audienceForScreenGroup(app: AppV2, group: BuilderScreenGroup): AppV2Audience {
  if (group === 'client') {
    const clients = [...clientRoleIds(app)]
    if (clients.length) return { kind: 'roles', roleIds: clients }
    return { kind: 'public' }
  }
  const team = app.roles
    .filter(role => !clientRoleIds(app).has(role.id))
    .map(role => role.id)
  if (team.length) return { kind: 'roles', roleIds: team }
  return { kind: 'roles', roleIds: app.roles.map(role => role.id) }
}

export function groupBuilderScreens(app: AppV2): { team: AppV2['screens']; client: AppV2['screens'] } {
  const team: AppV2['screens'] = []
  const client: AppV2['screens'] = []
  for (const screen of app.screens) {
    if (builderScreenGroup(screen, app) === 'client') client.push(screen)
    else team.push(screen)
  }
  return { team, client }
}

export function builderAudienceCaption(group: BuilderScreenGroup): string {
  return group === 'client' ? 'Как видит клиент' : 'Как видит команда'
}
