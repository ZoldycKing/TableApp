import { describe, expect, it } from 'vitest'
import { CURRENT_USER_FILTER, defaultViewConfig } from '@tableapp/schema'
import { resolveViewConfig } from './resolve-view-filter'

describe('resolveViewConfig', () => {
  it('rewrites current-user sentinels for email and member filters', () => {
    const config = defaultViewConfig('grid', 'flt')
    config.filter = {
      id: 'flt',
      conjunction: 'and',
      conditions: [
        { id: 'c1', fieldId: 'email', op: 'is', value: CURRENT_USER_FILTER },
        { id: 'c2', fieldId: 'member', op: 'has_any_of', value: [CURRENT_USER_FILTER] },
      ],
    }
    const resolved = resolveViewConfig(config, { id: 'u1', email: 'demo@tableapp.ru' })
    expect(resolved.filter.conditions[0]).toMatchObject({ value: 'demo@tableapp.ru' })
    expect(resolved.filter.conditions[1]).toMatchObject({ value: ['u1'] })
  })
})
