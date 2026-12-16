import { appPayments, db } from '@tableapp/db'
import type { AppPaymentEventPayload, AppPaymentMode, AppPaymentRowStatus, AppPaymentStatus } from '@tableapp/schema'
import { and, eq } from 'drizzle-orm'
import { decideAppPayment } from './decide'
import { publishDomainEvent } from './events'
import { appPaymentsProviderMode } from './config'
import { merchantProvider } from './provider'
import { loadShopCredentials } from './shop'
import { writePaymentStatusToRow } from './status-field'

function rowStatusFor(
  paymentStatus: AppPaymentStatus,
  mode: AppPaymentMode,
): AppPaymentRowStatus {
  if (paymentStatus === 'refunded') return 'refunded'
  if (paymentStatus === 'canceled') return 'canceled'
  if (paymentStatus === 'succeeded') {
    return mode === 'full' ? 'paid' : 'prepaid'
  }
  return 'pending'
}

function eventTypeFor(
  action: 'succeed' | 'cancel' | 'refund',
): 'app_payment.succeeded' | 'app_payment.failed' | 'app_payment.refunded' {
  if (action === 'succeed') return 'app_payment.succeeded'
  if (action === 'refund') return 'app_payment.refunded'
  return 'app_payment.failed'
}

/**
 * Уведомление — повод спросить правду у ЮKassa, затем решить и записать.
 */
export async function settleAppPayment(input: {
  paymentId?: string
  providerId?: string
}): Promise<{ ok: true; action: string } | { ok: false; error: string }> {
  const [known] = input.paymentId
    ? await db.select().from(appPayments).where(eq(appPayments.id, input.paymentId)).limit(1)
    : input.providerId
      ? await db.select().from(appPayments).where(eq(appPayments.providerId, input.providerId)).limit(1)
      : []
  if (!known) return { ok: false, error: 'Платёж не найден' }

  const creds = await loadShopCredentials(known.appId, known.workspaceId)
  if (!creds) return { ok: false, error: 'Магазин не подключён' }
  if (!known.providerId) return { ok: false, error: 'У платежа нет идентификатора провайдера' }

  const provider = merchantProvider(known.provider === 'yookassa' ? 'yookassa' : appPaymentsProviderMode())
  const truth = await provider.fetch(
    { shopId: creds.shopId, secretKey: creds.secretKey },
    known.providerId,
  )
  if (!truth) return { ok: false, error: 'Провайдер не знает этот платёж' }

  const decision = decideAppPayment(
    {
      status: known.status as AppPaymentStatus,
      amount: known.chargeAmount,
      currency: known.currency,
      providerAt: known.providerAt,
    },
    truth,
  )

  if (decision.action === 'refuse') return { ok: false, error: decision.reason }
  if (decision.action === 'none') return { ok: true, action: 'none' }

  const nextStatus: AppPaymentStatus =
    decision.action === 'succeed' ? 'succeeded'
      : decision.action === 'refund' ? 'refunded'
        : 'canceled'
  const mode = known.mode as AppPaymentMode
  const rowStatus = rowStatusFor(nextStatus, mode)

  await db.transaction(async tx => {
    const updated = await tx
      .update(appPayments)
      .set({
        status: nextStatus,
        paidAt: decision.action === 'succeed' ? decision.at : known.paidAt,
        providerAt: decision.at,
        updatedAt: new Date(),
      })
      .where(and(
        eq(appPayments.id, known.id),
        eq(appPayments.status, known.status),
      ))
      .returning({ id: appPayments.id })
    if (!updated[0]) return

    await writePaymentStatusToRow({
      workspaceId: known.workspaceId,
      tableId: known.tableId,
      rowId: known.rowId,
      status: rowStatus,
      connection: tx,
    })

    const payload: AppPaymentEventPayload = {
      paymentId: known.id,
      appId: known.appId,
      tableId: known.tableId,
      rowId: known.rowId,
      amountKopecks: known.chargeAmount,
      mode,
      rowStatus,
    }
    await publishDomainEvent(known.workspaceId, eventTypeFor(decision.action), payload, tx)
  })

  return { ok: true, action: decision.action }
}
