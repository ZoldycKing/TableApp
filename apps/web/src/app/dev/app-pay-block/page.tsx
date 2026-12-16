import { notFound } from 'next/navigation'
import {
  APP_PAYMENT_ROW_STATUS_LABELS,
  type AppPaymentRowStatus,
} from '@tableapp/schema'
import { ToastProvider } from '@/components/ui'
import { BuilderPayPreview } from '@/components/builder/v2/pay-block'
import { DevPaySettings } from './settings-client'
import { PRIVATE_PAGE } from '@/lib/seo'
import css from './page.module.css'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Блок Оплатить', ...PRIVATE_PAGE }

/**
 * Статические экраны C2 для скриншотов: настройки блока и карточка записи.
 * В production скрыто.
 */
export default async function DevAppPayBlockPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { state } = await searchParams
  const mode = state === 'record-paid' || state === 'record-prepaid' || state === 'record-pending' || state === 'record-noshop'
    ? 'record'
    : 'settings'
  const shopConnected = state !== 'settings-noshop' && state !== 'record-noshop'
  const status: AppPaymentRowStatus | null =
    state === 'record-paid' ? 'paid'
      : state === 'record-prepaid' ? 'prepaid'
        : state === 'record-pending' ? 'pending'
          : null

  return (
    <ToastProvider>
      <main data-dev-pay-block={state ?? 'settings'} className={css.page}>
        <header className={css.top}>
          <p className={css.crumb}>← К приложению / Запись клиентов / Конструктор</p>
          <h1 className={css.title}>{mode === 'settings' ? 'Свойства' : 'Запись'}</h1>
          <p className={css.sub}>
            {mode === 'settings'
              ? 'Блок «Оплатить»'
              : 'Стрижка · Анна Ким'}
          </p>
        </header>

        {mode === 'settings' ? (
          <section className={css.panel} aria-label="Настройки блока Оплатить">
            <h2 className={css.panelTitle}>Оплатить</h2>
            <DevPaySettings
              shopConnected={shopConnected}
              prepay={state === 'settings-prepay'}
            />
          </section>
        ) : (
          <section className={css.card} aria-label="Карточка записи с оплатой">
            <h2 className={css.cardTitle}>Стрижка</h2>
            <dl className={css.rows}>
              <div><dt>Клиент</dt><dd>Анна Ким</dd></div>
              <div><dt>Сумма</dt><dd>1 500 ₽</dd></div>
              <div>
                <dt>Оплата</dt>
                <dd>{status ? APP_PAYMENT_ROW_STATUS_LABELS[status] : '—'}</dd>
              </div>
            </dl>
            <BuilderPayPreview
              status={status}
              amountLabel={status === 'prepaid' ? 'Предоплата · 450 ₽' : 'К оплате · 1 500 ₽'}
              shopConnected={shopConnected}
              label="Оплатить"
            />
          </section>
        )}
      </main>
    </ToastProvider>
  )
}
