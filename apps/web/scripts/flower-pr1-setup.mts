/**
 * Flower PR1 demo install → /tmp/flower-pr1.json
 *
 * inventory-stage3a-setup.mts defines a mockSession object but never wires it
 * into authorizeWorkspace; the working path is the vitest visual-setup that
 * mocks `@/lib/session`.currentMember. This script delegates to that twin.
 *
 * Usage (from apps/web, DATABASE_URL set):
 *   pnpm exec tsx scripts/flower-pr1-setup.mts
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const envCandidates = [
  resolve(import.meta.dirname, '../.env'),
  resolve(import.meta.dirname, '../../../.env'),
]
for (const envFile of envCandidates) {
  if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile)
}
if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required')
  process.exit(1)
}

const result = spawnSync(
  'pnpm',
  ['exec', 'vitest', 'run', 'apps/web/src/lib/templates/flower-pr1.visual-setup.db.test.ts'],
  {
    cwd: resolve(import.meta.dirname, '../../..'),
    stdio: 'inherit',
    env: process.env,
  },
)

if (result.status !== 0) {
  console.error('Flower PR1 setup failed')
  process.exit(result.status ?? 1)
}

const fixturePath = '/tmp/flower-pr1.json'
if (!existsSync(fixturePath)) {
  console.error(`Expected fixture at ${fixturePath}`)
  process.exit(1)
}

console.log('Fixture ready:', readFileSync(fixturePath, 'utf8'))
process.exit(0)
