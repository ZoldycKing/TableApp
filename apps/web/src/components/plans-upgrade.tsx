'use client'

import {
  formatLimitAmount,
  planUpgradeCards,
  type Plan,
  type PlanId,
  type UsageKind,
} from '@tableapp/schema'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import { startPaymentAction } from '@/app/payment-actions'
import { Button, Modal, ruPlural } from '@/components/ui'
import css from './apps-workspace.module.css'

export type PaymentsMode = 'off' | 'test' | 'yookassa'

export type PlansUpgradeOpen = {
  notice?: string | null
  resource?: UsageKind | null
}

type PlansUpgradeValue = {
  openPlans: (opts?: PlansUpgradeOpen) => void
  closePlans: () => void
  planId: PlanId
}

const PlansUpgradeContext = createContext<PlansUpgradeValue | null>(null)

export function usePlansUpgrade(): PlansUpgradeValue {
  const value = useContext(PlansUpgradeContext)
  if (!value) {
    return {
      planId: 'free',
      openPlans: () => {},
      closePlans: () => {},
    }
  }
  return value
}

function money(plan: Plan): string {
  if (plan.monthlyPrice === 0) return 'бесплатно'
  return `${plan.monthlyPrice.toLocaleString('ru-RU')} ₽ / мес`
}

function limitLines(plan: Plan): string[] {
  return [
    `${formatLimitAmount('rows', plan.limits.rows)} ${ruPlural(plan.limits.rows, 'строка', 'строки', 'строк')}`,
    `${formatLimitAmount('fileBytes', plan.limits.fileBytes)} файлов`,
    `${plan.limits.publishedApps} ${ruPlural(plan.limits.publishedApps, 'приложение', 'приложения', 'приложений')}`,
    `${plan.limits.tables} ${ruPlural(plan.limits.tables, 'таблица', 'таблицы', 'таблиц')}`,
  ]
}

function PlansModalBody({
  currentPlanId,
  notice,
  paymentsMode,
  canPay,
  onClose,
}: {
  currentPlanId: PlanId
  notice: string | null
  paymentsMode: PaymentsMode
  canPay: boolean
  onClose: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const cards = planUpgradeCards(currentPlanId)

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
    <div className={css.plansModal}>
      {notice ? <p className={css.plansNotice} data-testid="plans-notice" role="status">{notice}</p> : null}
      <div className={css.plansGrid}>
        {cards.map(plan => {
          const current = plan.id === currentPlanId
          return (
            <article key={plan.id} className={css.plansCard} data-current={current || undefined}>
              <header className={css.plansCardHead}>
                <h3 className={css.plansCardTitle}>{plan.name}</h3>
                <p className={css.plansCardPrice}>{money(plan)}</p>
              </header>
              <ul className={css.plansCardLimits}>
                {limitLines(plan).map(line => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {current ? (
                <Button type="button" variant="secondary" size="sm" disabled>
                  Текущий
                </Button>
              ) : paymentsMode === 'off' || !canPay ? (
                paymentsMode === 'off' ? (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    href={`mailto:hello@tableapp.ru?subject=${encodeURIComponent(`Тариф «${plan.name}»`)}`}
                  >
                    Оставить заявку
                  </Button>
                ) : (
                  <Button type="button" variant="secondary" size="sm" disabled>
                    Скоро
                  </Button>
                )
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  loading={pending}
                  onClick={() => pay(plan.id)}
                >
                  Выбрать «{plan.name}»
                </Button>
              )}
            </article>
          )
        })}
      </div>
      {error ? <p role="alert" className={css.alert}>{error}</p> : null}
      {!canPay && paymentsMode !== 'off' ? (
        <p className={css.teamFoot}>Сменить тариф может владелец пространства.</p>
      ) : null}
      <div className={css.plansModalFoot}>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Закрыть
        </Button>
      </div>
    </div>
  )
}

export function PlansUpgradeProvider({
  planId,
  paymentsMode,
  canPay,
  children,
}: {
  planId: PlanId
  paymentsMode: PaymentsMode
  canPay: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const openPlans = useCallback((opts?: PlansUpgradeOpen) => {
    setNotice(opts?.notice ?? null)
    setOpen(true)
  }, [])

  const closePlans = useCallback(() => {
    setOpen(false)
    setNotice(null)
  }, [])

  const value = useMemo(
    () => ({ openPlans, closePlans, planId }),
    [openPlans, closePlans, planId],
  )

  return (
    <PlansUpgradeContext.Provider value={value}>
      {children}
      <Modal title="Тарифы" open={open} onClose={closePlans} size="lg" sheet>
        <PlansModalBody
          currentPlanId={planId}
          notice={notice}
          paymentsMode={paymentsMode}
          canPay={canPay}
          onClose={closePlans}
        />
      </Modal>
    </PlansUpgradeContext.Provider>
  )
}
