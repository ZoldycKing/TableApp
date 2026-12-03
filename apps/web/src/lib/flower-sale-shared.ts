/** Shared counter-sale helpers (client + server). */

export const FLOWER_SALE_DEFAULT_NAME = 'Свой букет'

export type FlowerSalePayment = 'cash' | 'card' | 'transfer'

export function flowerSalePaymentLabel(payment: FlowerSalePayment | string): string {
  if (payment === 'cash' || payment === 'Наличные') return 'Наличные'
  if (payment === 'card' || payment === 'Карта') return 'Карта'
  if (payment === 'transfer' || payment === 'Перевод') return 'Перевод'
  return String(payment || '—')
}

export function flowerSalePositionsWord(n: number) {
  const abs = Math.abs(Math.trunc(n)) % 100
  const dig = abs % 10
  if (abs > 10 && abs < 20) return 'позиций'
  if (dig === 1) return 'позиция'
  if (dig >= 2 && dig <= 4) return 'позиции'
  return 'позиций'
}

export function flowerSaleWord(n: number) {
  const abs = Math.abs(Math.trunc(n)) % 100
  const dig = abs % 10
  if (abs > 10 && abs < 20) return 'продаж'
  if (dig === 1) return 'продажа'
  if (dig >= 2 && dig <= 4) return 'продажи'
  return 'продаж'
}

/** Client-facing stem price: cost × (1 + markup%), rounded up to 10 ₽. */
export function flowerSaleStemPrice(cost: number, markupPercent = 100) {
  const markup = Number.isFinite(markupPercent) ? markupPercent : 100
  const raw = Math.max(0, cost) * (1 + markup / 100)
  if (!(raw > 0)) return 0
  return Math.ceil(raw / 10 - 1e-9) * 10
}
