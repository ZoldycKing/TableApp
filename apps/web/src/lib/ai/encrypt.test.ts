import { afterEach, describe, expect, it } from 'vitest'
import {
  aiSecretsReady,
  decryptSecret,
  encryptSecret,
  maskSecret,
  secretHint,
} from './encrypt'

const ORIGINAL = process.env.AI_SECRETS_KEY

afterEach(() => {
  if (ORIGINAL === undefined) delete process.env.AI_SECRETS_KEY
  else process.env.AI_SECRETS_KEY = ORIGINAL
})

describe('шифрование ключей ИИ', () => {
  it('без AI_SECRETS_KEY шифровать нельзя', () => {
    delete process.env.AI_SECRETS_KEY
    expect(aiSecretsReady()).toBe(false)
    expect(() => encryptSecret('sk-test')).toThrow(/AI_SECRETS_KEY/)
  })

  it('hex-ключ 32 байта шифрует и расшифровывает', () => {
    process.env.AI_SECRETS_KEY = 'a'.repeat(64)
    expect(aiSecretsReady()).toBe(true)
    const token = encryptSecret('sk-live-secret-value')
    expect(token).not.toContain('sk-live')
    expect(decryptSecret(token)).toBe('sk-live-secret-value')
  })

  it('base64-ключ 32 байта тоже подходит', () => {
    process.env.AI_SECRETS_KEY = Buffer.alloc(32, 7).toString('base64')
    const token = encryptSecret('anthropic-key-xxx')
    expect(decryptSecret(token)).toBe('anthropic-key-xxx')
  })

  it('маска показывает только хвост', () => {
    expect(maskSecret('sk-abcdefghijklmnop')).toBe('••••mnop')
    expect(maskSecret('short', 'xy12')).toBe('••••xy12')
    expect(secretHint('sk-abcdefghijklmnop')).toBe('mnop')
  })
})
