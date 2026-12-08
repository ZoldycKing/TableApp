import { describe, expect, it } from 'vitest'
import { appV2Fixture } from './fixture.test-utils'
import { audienceForScreenGroup, builderScreenGroup, groupBuilderScreens } from './screen-groups'

describe('builder screen groups', () => {
  it('keeps role-based team screens in Команда and public/client audience in Клиенты', () => {
    const app = appV2Fixture()
    const teamHome = app.screens[0]!
    const clientScreen = {
      ...teamHome,
      id: 'client_vitrine',
      name: 'Витрина',
      audience: { kind: 'public' as const },
    }
    const withClient = { ...app, screens: [...app.screens, clientScreen], roles: [...app.roles, { id: 'client', name: 'Клиент' }] }
    expect(builderScreenGroup(teamHome, withClient)).toBe('team')
    expect(builderScreenGroup(clientScreen, withClient)).toBe('client')
    const groups = groupBuilderScreens(withClient)
    expect(groups.client.map(screen => screen.id)).toContain('client_vitrine')
    expect(groups.team.every(screen => screen.id !== 'client_vitrine')).toBe(true)
  })

  it('builds audience for a new screen from the group', () => {
    const app = {
      ...appV2Fixture(),
      roles: [
        { id: 'owner', name: 'Владелец' },
        { id: 'staff', name: 'Сотрудник' },
        { id: 'client', name: 'Клиент' },
      ],
    }
    expect(audienceForScreenGroup(app, 'client')).toEqual({ kind: 'roles', roleIds: ['client'] })
    expect(audienceForScreenGroup(app, 'team')).toEqual({ kind: 'roles', roleIds: ['owner', 'staff'] })
  })
})
