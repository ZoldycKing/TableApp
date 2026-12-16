import { db, domainEvents } from '@tableapp/db'
import {
  newId,
  type AppPaymentEventPayload,
  type AppPaymentEventType,
} from '@tableapp/schema'
import type { Transaction } from '@/lib/db-transaction'

/** Записать доменное событие в outbox (обработчик — PR D). */
export async function publishDomainEvent(
  workspaceId: string,
  type: AppPaymentEventType,
  payload: AppPaymentEventPayload,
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
