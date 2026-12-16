import type { AppPaymentEventPayload, AppPaymentEventType } from '@tableapp/schema'
import type { Transaction } from '@/lib/db-transaction'
import { db } from '@tableapp/db'
import { publishDomainEvent as publish } from '@/lib/notifications/events'

/** Записать доменное событие оплаты в outbox (обработчик — движок уведомлений). */
export async function publishDomainEvent(
  workspaceId: string,
  type: AppPaymentEventType,
  payload: AppPaymentEventPayload,
  connection: Transaction | typeof db = db,
): Promise<string> {
  return publish(workspaceId, type, payload, connection)
}
