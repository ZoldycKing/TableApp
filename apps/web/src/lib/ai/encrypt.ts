import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Шифрование ключей сторонних ИИ-моделей на диске.
 *
 * Ключ берётся из `AI_SECRETS_KEY` (32 байта в base64 или 64 hex-символа).
 * Без него сохранять чужие API-ключи нельзя — встроенный GigaChat от этого
 * не зависит. AES-256-GCM: nonce 12 байт + tag 16 байт + ciphertext.
 */

const ALGO = 'aes-256-gcm'
const NONCE_LEN = 12
const TAG_LEN = 16

export function aiSecretsReady(): boolean {
  return Boolean(resolveKey())
}

export function aiSecretsHint(): string | null {
  if (aiSecretsReady()) return null
  return 'Сервер не настроен для хранения ключей (нет AI_SECRETS_KEY). Свою модель подключить пока нельзя — работает только встроенный GigaChat, если он доступен.'
}

function resolveKey(): Buffer | null {
  const raw = process.env.AI_SECRETS_KEY?.trim()
  if (!raw) return null
  if (/^[0-9a-fA-F]{64}$/.test(raw)) return Buffer.from(raw, 'hex')
  try {
    const buf = Buffer.from(raw, 'base64')
    if (buf.length === 32) return buf
  } catch {
    /* fall through */
  }
  // Dev convenience: derive a stable 32-byte key from a passphrase-like value.
  if (process.env.NODE_ENV !== 'production' && raw.length >= 16) {
    return createHash('sha256').update(`tableapp-ai-secrets:${raw}`).digest()
  }
  return null
}

function requireKey(): Buffer {
  const key = resolveKey()
  if (!key) {
    throw new Error('AI_SECRETS_KEY не задан')
  }
  return key
}

/** Шифротекст в base64url: nonce | tag | data. */
export function encryptSecret(plaintext: string): string {
  const key = requireKey()
  const nonce = randomBytes(NONCE_LEN)
  const cipher = createCipheriv(ALGO, key, nonce)
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return Buffer.concat([nonce, tag, encrypted]).toString('base64url')
}

export function decryptSecret(token: string): string {
  const key = requireKey()
  if (typeof token !== 'string' || token.length < 40 || !/^[\w-]+$/.test(token)) {
    throw new Error('Повреждённый шифротекст')
  }
  const bytes = Buffer.from(token, 'base64url')
  if (bytes.length < NONCE_LEN + TAG_LEN + 1) throw new Error('Повреждённый шифротекст')
  const nonce = bytes.subarray(0, NONCE_LEN)
  const tag = bytes.subarray(NONCE_LEN, NONCE_LEN + TAG_LEN)
  const data = bytes.subarray(NONCE_LEN + TAG_LEN)
  const decipher = createDecipheriv(ALGO, key, nonce)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

/** Маска ключа: «••••ab12». Короткие ключи маскируются целиком. */
export function maskSecret(secret: string, hint?: string): string {
  const tail = (hint ?? secret.slice(-4)).replace(/\s/g, '')
  if (!tail) return '••••••••'
  return `••••${tail.slice(-4)}`
}

export function secretHint(secret: string): string {
  return secret.replace(/\s/g, '').slice(-4)
}

/** Сравнение без утечки по времени — для тестов на «тот же ключ». */
export function secretsEqual(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}
