import type { AppPaymentKeyMode } from '@tableapp/schema'

/** Режим ключа ЮKassa по префиксу (ключ в UI не показываем). */
export function keyModeFromSecret(secretKey: string): AppPaymentKeyMode {
  const raw = secretKey.trim().toLowerCase()
  if (raw.startsWith('test_') || raw.startsWith('test-')) return 'test'
  if (raw.startsWith('live_') || raw.startsWith('live-')) return 'live'
  return 'unknown'
}
