/**
 * Update a payments row status for capture fixtures.
 * Usage: pnpm --filter @tableapp/db exec tsx scripts/set-payment-status.mts <id> <status>
 */
import { eq } from 'drizzle-orm'
import { db } from '../src/client.ts'
import { payments } from '../src/schema.ts'

const id = process.argv[2]
const status = process.argv[3]
const allowed = new Set(['pending', 'succeeded', 'canceled', 'refunded'])
if (!id || !status || !allowed.has(status)) {
  console.error('usage: tsx scripts/set-payment-status.mts <id> <pending|succeeded|canceled|refunded>')
  process.exit(1)
}

await db
  .update(payments)
  .set({
    status,
    updatedAt: new Date(),
    paidAt: status === 'succeeded' ? new Date() : null,
  })
  .where(eq(payments.id, id))

console.log('updated', id, status)
process.exit(0)
