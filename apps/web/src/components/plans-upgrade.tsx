'use client'

import {
  formatLimitAmount,
  limitReachedTitle,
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

type LimitLine = { kind: UsageKind; text: string }

function limitLines(plan: Plan): LimitLine[] {
  return [
    {
      kind: 'rows',
      text: `${formatLimitAmount('rows', plan.limits.rows)} ${ruPlural(plan.limits.rows, 'строка', 'строки', 'строк')}`,
    },
    {
      kind: 'fileBytes',
      text: `${formatLimitAmount('fileBytes', plan.limits.fileBytes)} файлов`,
    },
    {
      kind: 'publishedApps',
      text: `${plan.limits.publishedApps} ${ruPlural(plan.limits.publishedApps, 'приложение', 'приложения', 'приложений')}`,
    },
    {
      kind: 'tables',
      text: `${plan.limits.tables} ${ruPlural(plan.limits.tables, 'таблица', 'таблицы', 'таблиц')}`,
    },
  ]
}

function PlansModalBody({
  currentPlanId,
  resource,
  paymentsMode,
  canPay,
}: {
  currentPlanId: PlanId
  resource: UsageKind | null
  paymentsMode: PaymentsMode
  canPay: boolean
}) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const cards = planUpgradeCards(currentPlanId)
  const recommendedId = cards.find(plan => plan.id !== currentPlanId)?.id ?? null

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
      <div className={css.plansGrid} style={{ ['--plans-cols' as string]: String(Math.max(cards.length, 1)) }}>
        {cards.map(plan => {
          const current = plan.id === currentPlanId
          const recommended = plan.id === recommendedId
          return (
            <article
              key={plan.id}
              className={css.plansCard}
              data-current={current || undefined}
              data-recommended={recommended || undefined}
            >
              <header className={css.plansCardHead}>
                <h3 className={css.plansCardTitle}>{plan.name}</h3>
                {plan.monthlyPrice === 0 ? (
                  <p className={css.plansCardPriceMuted}>бесплатно</p>
                ) : (
                  <p className={css.plansCardPrice}>
                    <span className={css.plansCardPriceValue}>
                      {plan.monthlyPrice.toLocaleString('ru-RU')} ₽
                    </span>
                    <span className={css.plansCardPriceMuted}>/ мес</span>
                  </p>
                )}
              </header>
              <ul className={css.plansCardLimits}>
                {limitLines(plan).map(line => (
                  <li
                    key={line.kind}
                    className={resource === line.kind ? css.plansCardLimitHot : undefined}
                  >
                    {line.text}
                  </li>
                ))}
              </ul>
              <div className={css.plansCardAct}>
                {current ? (
                  <Button type="button" variant="secondary" size="sm" disabled>
                    Текущий
                  </Button>
                ) : paymentsMode === 'off' || !canPay ? (
                  paymentsMode === 'off' ? (
                    <Button
                      type="button"
                      variant={recommended ? 'primary' : 'secondary'}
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
                    variant={recommended ? 'primary' : 'secondary'}
                    size="sm"
                    loading={pending}
                    onClick={() => pay(plan.id)}
                  >
                    {recommended ? `Выбрать «${plan.name}»` : 'Оставить заявку'}
                  </Button>
                )}
              </div>
            </article>
          )
        })}
      </div>
      {error ? <p role="alert" className={css.alert}>{error}</p> : null}
      {!canPay && paymentsMode !== 'off' ? (
        <p className={css.teamFoot}>Сменить тариф может владелец пространства.</p>
      ) : null}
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
  const [resource, setResource] = useState<UsageKind | null>(null)

  const openPlans = useCallback((opts?: PlansUpgradeOpen) => {
    setNotice(opts?.notice ?? null)
    setResource(opts?.resource ?? null)
    setOpen(true)
  }, [])

  const closePlans = useCallback(() => {
    setOpen(false)
    setNotice(null)
    setResource(null)
  }, [])

  const value = useMemo(
    () => ({ openPlans, closePlans, planId }),
    [openPlans, closePlans, planId],
  )

  const title = resource ? limitReachedTitle(resource) : 'Тарифы'

  return (
    <PlansUpgradeContext.Provider value={value}>
      {children}
      <Modal
        title={title}
        description={notice || undefined}
        open={open}
        onClose={closePlans}
        size="lg"
        sheet
      >
        <PlansModalBody
          currentPlanId={planId}
          resource={resource}
          paymentsMode={paymentsMode}
          canPay={canPay}
        />
      </Modal>
    </PlansUpgradeContext.Provider>
  )
}
