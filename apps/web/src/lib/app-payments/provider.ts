/**
 * ЮKassa для магазина приложения (ключи владельца, не платформы).
 * В тестах и без боевого режима — in-memory mock с тем же контрактом.
 */

export type MerchantPaymentIntent = {
  id: string
  amount: number
  currency: string
  description: string
  returnUrl: string
  metadata: Record<string, string>
  /** Чек 54-ФЗ, если у магазина включена фискализация. */
  receipt?: {
    customer: { email?: string }
    items: { description: string; quantity: string; amount: { value: string; currency: string }; vat_code: number }[]
  }
}

export type MerchantProviderPayment = {
  providerId: string
  status: 'pending' | 'succeeded' | 'canceled' | 'refunded'
  refunded: number
  confirmationUrl: string | null
  amount: number
  currency: string
  at: Date
}

export type MerchantCredentials = { shopId: string; secretKey: string }

export type MerchantProvider = {
  name: 'yookassa' | 'mock'
  /** Лёгкая проверка ключей (список платежей / me). */
  verify(creds: MerchantCredentials): Promise<{ ok: true } | { ok: false; error: string }>
  create(creds: MerchantCredentials, intent: MerchantPaymentIntent): Promise<MerchantProviderPayment>
  fetch(creds: MerchantCredentials, providerId: string): Promise<MerchantProviderPayment | null>
}

const API = 'https://api.yookassa.ru/v3'

function rubles(kopecks: number): string {
  return (kopecks / 100).toFixed(2)
}

function authHeader(creds: MerchantCredentials): string {
  return `Basic ${Buffer.from(`${creds.shopId}:${creds.secretKey}`).toString('base64')}`
}

function toPayment(raw: unknown): MerchantProviderPayment {
  const payment = raw as {
    id: string
    status: string
    refunded_amount?: { value?: string }
    amount?: { value?: string; currency?: string }
    confirmation?: { confirmation_url?: string }
    created_at?: string
    captured_at?: string
  }
  const amount = Math.round(Number(payment.amount?.value ?? '0') * 100)
  const refunded = Math.round(Number(payment.refunded_amount?.value ?? '0') * 100)
  const status: MerchantProviderPayment['status'] =
    refunded > 0 && refunded >= amount
      ? 'refunded'
      : payment.status === 'succeeded'
        ? 'succeeded'
        : payment.status === 'canceled'
          ? 'canceled'
          : 'pending'
  return {
    providerId: payment.id,
    status,
    refunded,
    confirmationUrl: payment.confirmation?.confirmation_url ?? null,
    amount,
    currency: payment.amount?.currency ?? 'RUB',
    at: new Date(payment.captured_at ?? payment.created_at ?? Date.now()),
  }
}

function yookassaProvider(): MerchantProvider {
  return {
    name: 'yookassa',
    async verify(creds) {
      try {
        const response = await fetch(`${API}/me`, {
          headers: { authorization: authHeader(creds) },
        })
        if (response.ok) return { ok: true as const }
        if (response.status === 401 || response.status === 403) {
          return { ok: false as const, error: 'Неверный идентификатор магазина или секретный ключ' }
        }
        return { ok: false as const, error: `ЮKassa не ответила (${response.status})` }
      } catch {
        return { ok: false as const, error: 'Не удалось связаться с ЮKassa' }
      }
    },
    async create(creds, intent) {
      const response = await fetch(`${API}/payments`, {
        method: 'POST',
        headers: {
          authorization: authHeader(creds),
          'content-type': 'application/json',
          'Idempotence-Key': intent.id,
        },
        body: JSON.stringify({
          amount: { value: rubles(intent.amount), currency: intent.currency },
          capture: true,
          confirmation: { type: 'redirect', return_url: intent.returnUrl },
          description: intent.description,
          metadata: intent.metadata,
          ...(intent.receipt ? { receipt: intent.receipt } : {}),
        }),
      })
      if (!response.ok) {
        throw new Error(`ЮKassa отказала при создании платежа: ${response.status}`)
      }
      return toPayment(await response.json())
    },
    async fetch(creds, providerId) {
      const response = await fetch(`${API}/payments/${providerId}`, {
        headers: { authorization: authHeader(creds) },
      })
      if (response.status === 404) return null
      if (!response.ok) throw new Error(`ЮKassa не ответила о платеже: ${response.status}`)
      return toPayment(await response.json())
    },
  }
}

type Fake = MerchantProviderPayment & { id: string; shopId: string }

const fakes: Map<string, Fake> = ((globalThis as Record<string, unknown>).__tableappAppPaymentFakes ??=
  new Map<string, Fake>()) as Map<string, Fake>

function mockProvider(): MerchantProvider {
  return {
    name: 'mock',
    async verify(creds) {
      if (!creds.shopId.trim() || creds.secretKey.trim().length < 8) {
        return { ok: false, error: 'Неверный идентификатор магазина или секретный ключ' }
      }
      if (creds.secretKey.includes('bad')) {
        return { ok: false, error: 'Неверный идентификатор магазина или секретный ключ' }
      }
      return { ok: true }
    },
    async create(creds, intent) {
      const existing = fakes.get(intent.id)
      if (existing) return existing
      const payment: Fake = {
        id: intent.id,
        shopId: creds.shopId,
        providerId: `mock_${intent.id}`,
        status: 'pending',
        refunded: 0,
        confirmationUrl: `http://127.0.0.1:3000/dev/app-pay/${intent.id}`,
        amount: intent.amount,
        currency: intent.currency,
        at: new Date(),
      }
      fakes.set(intent.id, payment)
      fakes.set(payment.providerId, payment)
      return payment
    },
    async fetch(_creds, providerId) {
      return fakes.get(providerId) ?? null
    },
  }
}

/** Подтвердить mock-платёж (только test/dev). */
export function mockSucceedAppPayment(paymentId: string): MerchantProviderPayment | null {
  const payment = fakes.get(paymentId)
  if (!payment) return null
  const next = { ...payment, status: 'succeeded' as const, at: new Date(), confirmationUrl: null }
  fakes.set(payment.id, next)
  fakes.set(payment.providerId, next)
  return next
}

export function mockCancelAppPayment(paymentId: string): MerchantProviderPayment | null {
  const payment = fakes.get(paymentId)
  if (!payment) return null
  const next = { ...payment, status: 'canceled' as const, at: new Date(), confirmationUrl: null }
  fakes.set(payment.id, next)
  fakes.set(payment.providerId, next)
  return next
}

export function mockRefundAppPayment(paymentId: string): MerchantProviderPayment | null {
  const payment = fakes.get(paymentId)
  if (!payment || payment.status !== 'succeeded') return null
  const next = { ...payment, status: 'refunded' as const, refunded: payment.amount, at: new Date() }
  fakes.set(payment.id, next)
  fakes.set(payment.providerId, next)
  return next
}

export function merchantProvider(mode: 'mock' | 'yookassa'): MerchantProvider {
  return mode === 'yookassa' ? yookassaProvider() : mockProvider()
}
