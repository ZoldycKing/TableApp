import { notFound } from 'next/navigation'
import {
  cancelMockAppPaymentAction,
  confirmMockAppPaymentAction,
  refundMockAppPaymentAction,
} from '@/app/app-payment-actions'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Оплата', ...PRIVATE_PAGE }

/** Минимальная страница подтверждения mock-платежа (как /pay для подписки). */
export default async function DevAppPayPage({ params }: { params: Promise<{ paymentId: string }> }) {
  if (process.env.NODE_ENV === 'production' && process.env.APP_PAYMENTS_PROVIDER !== 'mock') notFound()
  const { paymentId } = await params

  return (
    <main style={{ maxWidth: 480, margin: '40px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: 20 }}>Тестовая оплата</h1>
      <p style={{ opacity: 0.75 }}>Платёж <code>{paymentId}</code></p>
      <form action={async () => { 'use server'; await confirmMockAppPaymentAction(paymentId) }} style={{ marginTop: 16 }}>
        <button type="submit" style={{ padding: '10px 16px', font: 'inherit', cursor: 'pointer' }}>
          Подтвердить оплату
        </button>
      </form>
      <form action={async () => { 'use server'; await cancelMockAppPaymentAction(paymentId) }} style={{ marginTop: 8 }}>
        <button type="submit" style={{ padding: '10px 16px', font: 'inherit', cursor: 'pointer' }}>
          Отменить
        </button>
      </form>
      <form action={async () => { 'use server'; await refundMockAppPaymentAction(paymentId) }} style={{ marginTop: 8 }}>
        <button type="submit" style={{ padding: '10px 16px', font: 'inherit', cursor: 'pointer' }}>
          Возврат
        </button>
      </form>
    </main>
  )
}
