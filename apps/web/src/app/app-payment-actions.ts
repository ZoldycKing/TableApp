'use server'

import { appPayments, apps, db } from '@tableapp/db'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { authorizeApp } from '@/lib/authorize'
import { canAdminister } from '@/lib/roles'
import {
  disconnectAppPaymentShop,
  loadAppPaymentShop,
  saveAppPaymentShop,
  testAppPaymentShop,
} from '@/lib/app-payments/shop'
import { startAppPayment } from '@/lib/app-payments/create'
import { settleAppPayment } from '@/lib/app-payments/settle'
import {
  mockCancelAppPayment,
  mockRefundAppPayment,
  mockSucceedAppPayment,
} from '@/lib/app-payments/provider'
import type { AppPaymentShopInput, StartAppPaymentInput } from '@tableapp/schema'

async function requireAppOwner(appId: string) {
  const auth = await authorizeApp(appId)
  if (!auth.ok) return auth
  if (!canAdminister(auth.member.role)) {
    return { ok: false as const, error: 'Настройки оплаты доступны владельцу пространства' }
  }
  const [app] = await db.select({ id: apps.id, workspaceId: apps.workspaceId }).from(apps).where(eq(apps.id, appId)).limit(1)
  if (!app || app.workspaceId !== auth.member.workspaceId) {
    return { ok: false as const, error: 'Приложение не найдено' }
  }
  return { ok: true as const, member: auth.member, app }
}

export async function loadAppPaymentShopAction(appId: string) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  return { ok: true as const, shop: await loadAppPaymentShop(appId, gate.member.workspaceId) }
}

export async function saveAppPaymentShopAction(appId: string, input: AppPaymentShopInput) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  const result = await saveAppPaymentShop(appId, gate.member.workspaceId, input)
  if (result.ok) revalidatePath(`/apps/${appId}/payments`)
  return result
}

export async function testAppPaymentShopAction(appId: string, draft?: AppPaymentShopInput | null) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  return testAppPaymentShop(appId, gate.member.workspaceId, draft)
}

export async function disconnectAppPaymentShopAction(appId: string) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  const result = await disconnectAppPaymentShop(appId, gate.member.workspaceId)
  if (result.ok) revalidatePath(`/apps/${appId}/payments`)
  return result
}

export async function startAppPaymentAction(input: StartAppPaymentInput) {
  const gate = await requireAppOwner(input.appId)
  if (!gate.ok) return gate
  return startAppPayment(gate.member.workspaceId, gate.member.userId, input)
}

/** Конечный пользователь: создать платёж по записи (или вернуть pending). */
export async function startRecordAppPaymentAction(input: StartAppPaymentInput) {
  const auth = await authorizeApp(input.appId)
  if (!auth.ok) return auth
  const [app] = await db.select({ id: apps.id, workspaceId: apps.workspaceId }).from(apps).where(eq(apps.id, input.appId)).limit(1)
  if (!app || app.workspaceId !== auth.member.workspaceId) {
    return { ok: false as const, error: 'Приложение не найдено' }
  }
  return startAppPayment(auth.member.workspaceId, auth.member.userId, input)
}

/** После возврата с ЮKassa — дотянуть статус и текст тоста. */
export async function settleReturnAppPaymentAction(paymentId: string) {
  const [payment] = await db
    .select({ appId: appPayments.appId, workspaceId: appPayments.workspaceId })
    .from(appPayments)
    .where(eq(appPayments.id, paymentId))
    .limit(1)
  if (!payment) return { ok: false as const, error: 'Платёж не найден' }
  const auth = await authorizeApp(payment.appId)
  if (!auth.ok) return auth
  if (auth.member.workspaceId !== payment.workspaceId) {
    return { ok: false as const, error: 'Платёж не найден' }
  }
  const result = await settleAppPayment({ paymentId })
  if (!result.ok) return result
  const message =
    result.action === 'succeed' ? 'Оплата прошла'
      : result.action === 'cancel' ? 'Оплата отменена'
        : result.action === 'refund' ? 'Оформлен возврат'
          : 'Статус оплаты обновлён'
  return { ok: true as const, action: result.action, message }
}

/** Dev/test: подтвердить mock-платёж и прогнать settle. */
export async function confirmMockAppPaymentAction(paymentId: string) {
  if (process.env.NODE_ENV === 'production' && process.env.APP_PAYMENTS_PROVIDER !== 'mock') {
    return { ok: false as const, error: 'Недоступно' }
  }
  if (!mockSucceedAppPayment(paymentId)) return { ok: false as const, error: 'Платёж не найден' }
  return settleAppPayment({ paymentId })
}

export async function cancelMockAppPaymentAction(paymentId: string) {
  if (process.env.NODE_ENV === 'production' && process.env.APP_PAYMENTS_PROVIDER !== 'mock') {
    return { ok: false as const, error: 'Недоступно' }
  }
  if (!mockCancelAppPayment(paymentId)) return { ok: false as const, error: 'Платёж не найден' }
  return settleAppPayment({ paymentId })
}

export async function refundMockAppPaymentAction(paymentId: string) {
  if (process.env.NODE_ENV === 'production' && process.env.APP_PAYMENTS_PROVIDER !== 'mock') {
    return { ok: false as const, error: 'Недоступно' }
  }
  if (!mockRefundAppPayment(paymentId)) return { ok: false as const, error: 'Платёж не найден' }
  return settleAppPayment({ paymentId })
}
