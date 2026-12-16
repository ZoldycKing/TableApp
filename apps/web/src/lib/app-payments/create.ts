import { appPayments, db } from '@tableapp/db'
import {
  newId,
  startAppPaymentInputSchema,
  type StartAppPaymentInput,
} from '@tableapp/schema'
import { and, asc, eq } from 'drizzle-orm'
import { appPaymentsAccess, appPaymentsProviderMode } from './config'
import { chargeKopecks } from './charge'
import { merchantProvider } from './provider'
import { loadShopCredentials } from './shop'
import { writePaymentStatusToRow } from './status-field'

export type StartAppPaymentResult =
  | { ok: true; paymentId: string; confirmationUrl: string; chargeKopecks: number; reused?: boolean }
  | { ok: false; error: string }

export async function startAppPayment(
  workspaceId: string,
  actorId: string | null,
  input: StartAppPaymentInput,
  options?: { appUrl?: string },
): Promise<StartAppPaymentResult> {
  const access = await appPaymentsAccess(workspaceId)
  if (!access.ok) return { ok: false, error: access.reason }

  const parsed = startAppPaymentInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Проверьте сумму и параметры оплаты' }

  const charged = chargeKopecks(parsed.data)
  if (!charged.ok) return charged

  const creds = await loadShopCredentials(parsed.data.appId, workspaceId)
  if (!creds) return { ok: false, error: 'Подключите магазин ЮKassa в настройках оплаты' }

  // Повторное нажатие не создаёт дубль, пока предыдущий платёж pending.
  const [pending] = await db
    .select()
    .from(appPayments)
    .where(and(
      eq(appPayments.appId, parsed.data.appId),
      eq(appPayments.tableId, parsed.data.tableId),
      eq(appPayments.rowId, parsed.data.rowId),
      eq(appPayments.status, 'pending'),
    ))
    .orderBy(asc(appPayments.createdAt))
    .limit(1)
  if (pending?.confirmationUrl) {
    return {
      ok: true,
      paymentId: pending.id,
      confirmationUrl: pending.confirmationUrl,
      chargeKopecks: pending.chargeAmount,
      reused: true,
    }
  }

  const paymentId = newId('appPayment')
  const baseReturn = parsed.data.returnUrl
    ?? `${(options?.appUrl ?? process.env.APP_URL ?? 'http://127.0.0.1:3000').replace(/\/$/, '')}/apps/${encodeURIComponent(parsed.data.appId)}`
  const returnUrl = (() => {
    try {
      const url = new URL(baseReturn)
      url.searchParams.set('pay', paymentId)
      return url.toString()
    } catch {
      return baseReturn
    }
  })()
  const description = (parsed.data.description ?? 'Оплата').slice(0, 250)

  const receipt = creds.fiscalEnabled
    ? {
        customer: { ...(parsed.data.customerEmail ? { email: parsed.data.customerEmail } : {}) },
        items: [{
          description: description.slice(0, 128),
          quantity: '1.00',
          amount: { value: (charged.charge / 100).toFixed(2), currency: 'RUB' },
          vat_code: 1,
        }],
      }
    : undefined

  await db.insert(appPayments).values({
    id: paymentId,
    workspaceId,
    appId: parsed.data.appId,
    tableId: parsed.data.tableId,
    rowId: parsed.data.rowId,
    amount: parsed.data.amountKopecks,
    chargeAmount: charged.charge,
    currency: 'RUB',
    mode: parsed.data.mode,
    status: 'pending',
    provider: appPaymentsProviderMode() === 'yookassa' ? 'yookassa' : 'mock',
    description,
    receiptSent: Boolean(receipt),
    actorId,
  })

  try {
    const provider = merchantProvider(appPaymentsProviderMode())
    const created = await provider.create(
      { shopId: creds.shopId, secretKey: creds.secretKey },
      {
        id: paymentId,
        amount: charged.charge,
        currency: 'RUB',
        description,
        returnUrl,
        metadata: {
          paymentId,
          appId: parsed.data.appId,
          tableId: parsed.data.tableId,
          rowId: parsed.data.rowId,
        },
        ...(receipt ? { receipt } : {}),
      },
    )
    if (!created.confirmationUrl) {
      return { ok: false, error: 'Провайдер не вернул ссылку на оплату' }
    }
    await db
      .update(appPayments)
      .set({
        providerId: created.providerId,
        confirmationUrl: created.confirmationUrl,
        providerAt: created.at,
        updatedAt: new Date(),
      })
      .where(eq(appPayments.id, paymentId))
    await writePaymentStatusToRow({
      workspaceId,
      tableId: parsed.data.tableId,
      rowId: parsed.data.rowId,
      status: 'pending',
    })
    return {
      ok: true,
      paymentId,
      confirmationUrl: created.confirmationUrl,
      chargeKopecks: charged.charge,
    }
  } catch (error) {
    await db
      .update(appPayments)
      .set({ status: 'canceled', updatedAt: new Date() })
      .where(eq(appPayments.id, paymentId))
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Не удалось создать платёж',
    }
  }
}
