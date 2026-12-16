import { NextResponse } from 'next/server'
import { settleAppPayment } from '@/lib/app-payments/settle'
import { fromProvider } from '@/lib/payments/sender'
import { appPaymentsFlagEnabled } from '@/lib/app-payments/config'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Webhook ЮKassa для платежей приложений.
 * Телу не доверяем: IP + повторный GET статуса.
 */
export async function POST(request: Request) {
  if (!appPaymentsFlagEnabled()) {
    return NextResponse.json({ ok: false }, { status: 404 })
  }

  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  const real = request.headers.get('x-real-ip')?.trim()
  const ip = forwarded || real || ''
  // В mock/dev пропускаем без IP allowlist.
  const allowAny = process.env.NODE_ENV !== 'production' || process.env.APP_PAYMENTS_PROVIDER === 'mock'
  if (!allowAny && !fromProvider(ip)) {
    return NextResponse.json({ ok: false }, { status: 403 })
  }

  let body: { object?: { id?: string; metadata?: { paymentId?: string } } }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  const providerId = typeof body.object?.id === 'string' ? body.object.id : undefined
  const paymentId = typeof body.object?.metadata?.paymentId === 'string'
    ? body.object.metadata.paymentId
    : undefined
  if (!providerId && !paymentId) {
    return NextResponse.json({ ok: false }, { status: 400 })
  }

  const result = await settleAppPayment({ paymentId, providerId })
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 422 })
  }
  return NextResponse.json({ ok: true, action: result.action })
}
