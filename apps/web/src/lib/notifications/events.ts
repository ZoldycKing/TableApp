import { db, domainEvents } from '@tableapp/db'
import { newId, type NotificationEventType } from '@tableapp/schema'
import type { Transaction } from '@/lib/db-transaction'

/** Записать доменное событие в outbox. */
export async function publishDomainEvent(
  workspaceId: string,
  type: NotificationEventType | (string & {}),
  payload: Record<string, unknown>,
  connection: Transaction | typeof db = db,
): Promise<string> {
  const id = newId('domainEvent')
  await connection.insert(domainEvents).values({
    id,
    workspaceId,
    type,
    payload,
  })
  return id
}
