// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { deviceName } from './security-panel'

describe('deviceName', () => {
  it('parses browser and OS from a normal user-agent', () => {
    expect(
      deviceName(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      ),
    ).toBe('Chrome · Windows')
  })

  it('falls back to a calm label when the agent is missing or opaque', () => {
    expect(deviceName(null)).toBe('Устройство')
    expect(deviceName('')).toBe('Устройство')
    expect(deviceName('SomeCustomAgent/1.0')).toBe('Устройство')
  })
})
