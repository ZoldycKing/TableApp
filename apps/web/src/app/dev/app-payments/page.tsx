import { notFound } from 'next/navigation'
import {
  APP_PAYMENT_WEBHOOK_EVENTS,
  type AppPaymentShopPublic,
} from '@tableapp/schema'
import { AppPaymentSettings } from '@/components/app-payment-settings'
import { AppSettingsShell } from '@/components/app-settings-shell'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Оплата', ...PRIVATE_PAGE }

const APP_NAME = 'Запись клиентов'

/** Правдоподобный https для скринов (не 127.0.0.1). */
const DEMO_WEBHOOK = 'https://app.tableapp.ru/api/app-payments/yookassa'

const empty: AppPaymentShopPublic = {
  connected: false,
  shopId: null,
  secretSaved: false,
  keyMode: null,
  fiscalEnabled: false,
  lastCheckOk: null,
  lastCheckAt: null,
  connectedAt: null,
  lastWebhookAt: null,
  webhookUrl: DEMO_WEBHOOK,
  available: true,
  reason: null,
}

const connected: AppPaymentShopPublic = {
  connected: true,
  shopId: '109087',
  secretSaved: true,
  keyMode: 'test',
  fiscalEnabled: true,
  lastCheckOk: true,
  lastCheckAt: '2026-03-15T10:00:00.000Z',
  connectedAt: '2026-03-15T10:00:00.000Z',
  lastWebhookAt: null,
  webhookUrl: DEMO_WEBHOOK,
  available: true,
  reason: null,
}

/**
 * Статические состояния экрана настроек для скриншотов (C1).
 * В production скрыто.
 */
export default async function DevAppPaymentsPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { state } = await searchParams
  const mode = state === 'connected' || state === 'disconnect'
    ? 'connected'
    : state === 'form'
      ? 'form'
      : 'empty'

  const initial = mode === 'connected' ? connected : empty

  return (
    <main data-dev-payments={state ?? 'empty'} style={{ minHeight: '100vh', background: 'var(--sc-bg)' }}>
      <AppSettingsShell appId="app_dev_pay" appName={APP_NAME} section="payments" showPayments>
        <AppPaymentSettings
          appId="app_dev_pay"
          appName={APP_NAME}
          initial={initial}
          defaultFormOpen={mode === 'form'}
          defaultDisconnectOpen={state === 'disconnect'}
        />
      </AppSettingsShell>
      {/* Справка для ручной проверки списка событий в форме. */}
      <span hidden>{APP_PAYMENT_WEBHOOK_EVENTS.join(',')}</span>
    </main>
  )
}
