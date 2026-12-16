import { describe, expect, it } from 'vitest'
import { keyModeFromSecret } from './key-mode'

describe('keyModeFromSecret', () => {
  it('распознаёт test_ и live_', () => {
    expect(keyModeFromSecret('test_ABCDEF')).toBe('test')
    expect(keyModeFromSecret('live_ABCDEF')).toBe('live')
  })

  it('иначе unknown', () => {
    expect(keyModeFromSecret('sk_something')).toBe('unknown')
  })
})
