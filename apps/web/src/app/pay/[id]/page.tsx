import { db, payments } from '@tableapp/db'
import { PLANS, type PlanId } from '@tableapp/schema'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import {
  ConfirmTestPayment,
  type ConfirmTestPaymentDemo,
} from '@/components/confirm-test-payment'
import { Badge, PageHeader, formatRuDate } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'
import { paymentsMode } from '@/lib/payments/provider'
import { requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'

/**
 * Страница проверочного контура оплаты.
 *
 * Стоит вместо платёжной страницы провайдера и существует только при
 * `PAYMENTS_MODE=test`. В рабочем виде её нет: сюда человека отправляет
 * настоящий провайдер, а не мы.
 *
 * Нужна, чтобы пройти весь путь — создание платежа, подтверждение,
 * продление срока, возврат — не трогая настоящих денег и не дожидаясь
 * договора с банком.
 */

export const metadata = { ...PRIVATE_PAGE, title: 'Оплата заказа' }
export const dynamic = 'force-dynamic'

const money = new Intl.NumberFormat('ru-RU')

const STATUS: Record<string, { label: string; tone: 'wait' | 'ok' | 'bad' | 'neutral' }> = {
  pending: { label: 'ожидает оплаты', tone: 'wait' },
  succeeded: { label: 'оплачен', tone: 'ok' },
  canceled: { label: 'отменён', tone: 'bad' },
  refunded: { label: 'возвращён', tone: 'neutral' },
}

function dayLabel(iso: string | Date | null | undefined) {
  if (!iso) return ''
  const date = typeof iso === 'string' ? new Date(iso) : iso
  if (Number.isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return formatRuDate(`${y}-${m}-${d}`)
}

function demoFromSearch(raw: string | undefined): ConfirmTestPaymentDemo | null {
  if (process.env.NODE_ENV === 'production') return null
  if (raw === 'loading' || raw === 'error') return raw
  return null
}

export default async function TestPaymentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ demo?: string }>
}) {
  if (paymentsMode() !== 'test') notFound()

  const member = await requireMember()
  const { id } = await params
  const { demo: demoRaw } = await searchParams
  const demo = demoFromSearch(demoRaw)

  const [payment] = await db.select().from(payments).where(eq(payments.id, id)).limit(1)
  // Чужой платёж не показываем даже проверочный: пространство у каждого своё.
  if (!payment || payment.workspaceId !== member.workspaceId) notFound()

  const plan = PLANS[payment.plan as PlanId]
  const status = STATUS[payment.status] ?? {
    label: payment.status,
    tone: 'neutral' as const,
  }
  const created = dayLabel(payment.createdAt)
  const done = payment.status !== 'pending'

  return (
    <main className="mx-auto w-full max-w-md px-6 py-16">
      <p className={css.usageAlert} role="note">
        <span className={css.hint}>
          Проверочный контур. Денег не списывается, настоящая оплата здесь
          не проверяется — только наша половина: подтверждение, продление срока
          и возврат.
        </span>
      </p>

      <div className="mt-6">
        <PageHeader
          title={`Оплата тарифа «${plan?.name ?? payment.plan}»`}
          subtitle={(
            <>
              <span className="inline-flex items-center gap-2">
                <Badge tone={status.tone}>{status.label}</Badge>
                <span>
                  {money.format(payment.amount / 100)} ₽ за {payment.months} мес.
                  {created ? ` · ${created}` : ''}
                </span>
              </span>
            </>
          )}
        />
      </div>

      <ConfirmTestPayment id={payment.id} done={done} demo={demo} />
    </main>
  )
}
