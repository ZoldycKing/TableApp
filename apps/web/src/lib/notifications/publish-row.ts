import type { NotificationEventType } from '@tableapp/schema'
import type { Transaction } from '@/lib/db-transaction'
import { db } from '@tableapp/db'
import { publishDomainEvent } from './events'

/** Outbox-событие по записи таблицы (для рецептов уведомлений). */
export async function publishRowNotificationEvent(
  workspaceId: string,
  type: Extract<NotificationEventType, 'row.created' | 'row.updated'>,
  payload: {
    tableId: string
    rowId: string
    data?: Record<string, unknown>
    appId?: string
  },
  connection: Transaction | typeof db = db,
): Promise<void> {
  await publishDomainEvent(workspaceId, type, payload, connection)
}
