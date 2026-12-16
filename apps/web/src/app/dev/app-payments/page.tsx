import { notFound } from 'next/navigation'
import { AppPaymentSettings } from '@/components/app-payment-settings'
import type { AppPaymentShopPublic } from '@tableapp/schema'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Оплата', ...PRIVATE_PAGE }

const empty: AppPaymentShopPublic = {
  connected: false,
  shopIdMasked: null,
  secretMasked: null,
  fiscalEnabled: false,
  lastCheckOk: null,
  lastCheckAt: null,
  connectedAt: null,
  available: true,
  reason: null,
}

const connected: AppPaymentShopPublic = {
  connected: true,
  shopIdMasked: '••••9087',
  secretMasked: '••••k3y9',
  fiscalEnabled: true,
  lastCheckOk: true,
  lastCheckAt: '2026-03-15T10:00:00.000Z',
  connectedAt: '2026-03-15T10:00:00.000Z',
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
  const mode = state === 'connected' ? 'connected' : state === 'form' ? 'form' : 'empty'

  const initial = mode === 'connected' ? connected : empty

  return (
    <main data-dev-payments={mode} style={{ minHeight: '100vh', background: 'var(--sc-bg)' }}>
      <AppPaymentSettings
        appId="app_dev_pay"
        appName="Демо-приложение"
        initial={initial}
        defaultFormOpen={mode === 'form'}
      />
    </main>
  )
}
