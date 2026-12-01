'use client'

import { PLANS, type PlanId } from '@tableapp/schema'
import { useState, useTransition } from 'react'
import { startPaymentAction } from '@/app/payment-actions'
import { Button, formatRuDate } from '@/components/ui'
import css from './apps-workspace.module.css'

export type SubscriptionView = {
  planId: PlanId
  paidPlan: PlanId | null
  status: 'free' | 'active' | 'ended' | 'refunded'
  periodEnd: string | null
  mode: 'off' | 'test' | 'yookassa'
  canPay: boolean
}

export type PaymentView = {
  id: string
  plan: string
  amount: number
  currency: string
  status: string
  createdAt: string
  paidAt: string | null
  confirmationUrl: string | null
}

const money = new Intl.NumberFormat('ru-RU')

const STATUS: Record<string, string> = {
  pending: 'ожидает оплаты',
  succeeded: 'оплачен',
  canceled: 'отменён',
  refunded: 'возвращён',
}

function dayLabel(value: string | Date): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return formatRuDate(`${y}-${m}-${d}`)
}

export function SubscriptionPanel({
  subscription,
  history,
}: {
  subscription: SubscriptionView
  history: PaymentView[]
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const plan = PLANS[subscription.planId]
  const until = subscription.periodEnd ? dayLabel(subscription.periodEnd) : null

  const pay = (planId: PlanId) => {
    setError(null)
    startTransition(async () => {
      const result = await startPaymentAction(planId)
      if (!result.ok) {
        setError(result.error)
        return
      }
      window.location.href = result.url
    })
  }

  return (
    <section className={`${css.usageSection} ${css.usageSubscription}`} aria-labelledby="subscription-title">
      <h2 id="subscription-title" className={css.teamTitle}>Подписка</h2>

      <p className={css.hint}>
        Действует тариф <span className={css.usagePlanName}>«{plan.name}»</span>.
        {subscription.status === 'active' && until ? ` Оплачен до ${until}.` : null}
        {subscription.status === 'ended' && until
          ? ` Оплаченный срок кончился ${until}: пространство вернулось на бесплатный тариф. Таблицы, приложения и строки на месте — ограничение действует только на новое.`
          : null}
        {subscription.status === 'refunded'
          ? ' Платёж возвращён, подписка закрыта. Данные не тронуты.'
          : null}
      </p>

      {subscription.status === 'active' ? (
        <p className={css.hint}>
          Автопродления нет: оплата разовая. Оплатить следующий срок можно
          в любой момент — оставшиеся дни не сгорают, новый срок прибавляется
          к ним.
        </p>
      ) : null}

      {subscription.mode === 'off' ? (
        <p className={css.usageNotice}>
          Сейчас доступен бесплатный тариф. Платные тарифы пока нельзя подключить.
          Обсудить нужный объём данных можно по почте{' '}
          <a className={css.textLink} href="mailto:hello@tableapp.ru">hello@tableapp.ru</a>.
        </p>
      ) : null}

      {subscription.mode === 'test' ? (
        <p className={css.usageNotice}>
          Проверочный контур оплаты: деньги не списываются, платёж подтверждается
          вручную. Так проверяется наша половина — создание платежа, продление
          срока, возврат.
        </p>
      ) : null}

      {subscription.canPay && subscription.mode !== 'off' ? (
        <div className={css.usagePayActs}>
          {(['start', 'business', 'scale'] as const).map(id => (
            <Button
              key={id}
              type="button"
              variant="secondary"
              size="sm"
              loading={pending}
              onClick={() => pay(id)}
            >
              «{PLANS[id].name}» — {money.format(PLANS[id].monthlyPrice)} ₽ / мес
            </Button>
          ))}
        </div>
      ) : null}

      {!subscription.canPay ? (
        <p className={css.teamFoot}>Оплатить подписку может владелец пространства.</p>
      ) : null}

      {error ? <p role="alert" className={css.alert}>{error}</p> : null}

      {history.length > 0 ? (
        <div className={css.usageHistory}>
          <h3 className={css.teamTitle}>История платежей</h3>
          <ul className={css.panelList}>
            {history.map(payment => (
              <li key={payment.id} className={css.usageTableRow}>
                <span>
                  {dayLabel(payment.createdAt)} · тариф «
                  {PLANS[payment.plan as PlanId]?.name ?? payment.plan}»
                </span>
                <span className={css.panelMeta}>
                  {money.format(payment.amount / 100)} ₽ · {STATUS[payment.status] ?? payment.status}
                  {payment.status === 'pending' && payment.confirmationUrl ? (
                    <>
                      {' · '}
                      <a className={css.textLink} href={payment.confirmationUrl}>оплатить</a>
                    </>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}
