import type { AppPaymentStatus } from '@tableapp/schema'
import type { MerchantProviderPayment } from './provider'

export type AppPaymentDecision =
  | { action: 'none' }
  | { action: 'succeed'; at: Date }
  | { action: 'cancel'; at: Date }
  | { action: 'refund'; at: Date }
  | { action: 'refuse'; reason: string }

/**
 * Чистая сверка нашего платежа с правдой провайдера.
 * Повтор и опоздавшие уведомления не откатывают succeeded → cancel.
 */
export function decideAppPayment(
  known: { status: AppPaymentStatus; amount: number; currency: string; providerAt: Date | null },
  truth: MerchantProviderPayment,
): AppPaymentDecision {
  if (truth.currency !== known.currency) {
    return { action: 'refuse', reason: 'Валюта платежа не совпала' }
  }
  if (truth.amount !== known.amount) {
    return { action: 'refuse', reason: 'Сумма платежа не совпала' }
  }
  if (known.providerAt && truth.at < known.providerAt) {
    return { action: 'none' }
  }
  if (known.status === truth.status) return { action: 'none' }

  if (truth.status === 'succeeded') {
    if (known.status === 'refunded') return { action: 'none' }
    return { action: 'succeed', at: truth.at }
  }
  if (truth.status === 'canceled') {
    if (known.status === 'succeeded' || known.status === 'refunded') return { action: 'none' }
    return { action: 'cancel', at: truth.at }
  }
  if (truth.status === 'refunded') {
    if (known.status !== 'succeeded' && known.status !== 'refunded') {
      return { action: 'refuse', reason: 'Возврат без успешной оплаты' }
    }
    if (known.status === 'refunded') return { action: 'none' }
    return { action: 'refund', at: truth.at }
  }
  return { action: 'none' }
}
