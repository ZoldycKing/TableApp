import { APP_PAYMENTS_PLANS, type PlanId } from '@tableapp/schema'
import { activePlan } from '@/lib/plan'

/** Глобальный флаг: без него UI и API оплаты в приложениях молчат. */
export function appPaymentsFlagEnabled(): boolean {
  const raw = process.env.PAYMENTS_ENABLED?.trim().toLowerCase()
  return raw === '1' || raw === 'true' || raw === 'yes'
}

/** Дорогие тарифы из конфига — сами тарифы не создаём, только проверка. */
export function appPaymentsPlanAllowed(planId: PlanId): boolean {
  return (APP_PAYMENTS_PLANS as readonly string[]).includes(planId)
}

export async function appPaymentsAccess(workspaceId: string): Promise<
  { ok: true; planId: PlanId } | { ok: false; reason: string }
> {
  if (!appPaymentsFlagEnabled()) {
    return { ok: false, reason: 'Приём оплаты в приложениях пока недоступен' }
  }
  const plan = await activePlan(workspaceId)
  if (!appPaymentsPlanAllowed(plan.id)) {
    return {
      ok: false,
      reason: 'Оплата в приложениях входит в тарифы «Бизнес» и «Масштаб»',
    }
  }
  return { ok: true, planId: plan.id }
}

/** Режим провайдера для магазинов приложений: mock в test/dev без ключей. */
export function appPaymentsProviderMode(): 'mock' | 'yookassa' {
  if (process.env.APP_PAYMENTS_PROVIDER?.trim().toLowerCase() === 'yookassa') return 'yookassa'
  if (process.env.NODE_ENV === 'test') return 'mock'
  if (process.env.APP_PAYMENTS_PROVIDER?.trim().toLowerCase() === 'mock') return 'mock'
  // Dev без явного режима — mock, чтобы UI и тесты работали без ключей.
  if (process.env.NODE_ENV !== 'production') return 'mock'
  return 'yookassa'
}

/**
 * Публичный URL уведомлений для кабинета ЮKassa.
 * Берём SITE_URL / APP_URL / PUBLIC_URL — не host запроса.
 * В production ЮKassa принимает только https: иначе null (UI покажет подсказку про домен).
 */
export function appPaymentsWebhookUrl(): string | null {
  const base = (
    process.env.SITE_URL
    ?? process.env.APP_URL
    ?? process.env.PUBLIC_URL
    ?? ''
  ).trim().replace(/\/$/, '')
  if (!base) return null
  let parsed: URL
  try {
    parsed = new URL(base)
  } catch {
    return null
  }
  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    return null
  }
  return `${base}/api/app-payments/yookassa`
}
