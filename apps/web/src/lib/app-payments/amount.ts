import type { AppPaymentMode } from '@tableapp/schema'
import { chargeKopecks } from './charge'

/** Рубли из поля записи → копейки (округление до копейки). */
export function rublesToKopecks(rubles: number): number {
  return Math.round(rubles * 100)
}

/** Формат «1 500 ₽» / «1 500,50 ₽» из копеек. */
export function formatKopecks(kopecks: number): string {
  if (!Number.isFinite(kopecks)) return '—'
  const rubles = kopecks / 100
  const fraction = Math.abs(kopecks % 100)
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: fraction === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rubles)
}

/** Число из ячейки: number или строка с запятой/пробелами. */
export function parseRublesValue(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw
  if (typeof raw !== 'string') return null
  const normalized = raw.trim().replace(/\s/g, '').replace(',', '.')
  if (!normalized) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

export function resolveAmountKopecks(input: {
  kind: 'field' | 'fixed'
  fieldValue?: unknown
  fixedRubles?: number
}): { ok: true; amountKopecks: number } | { ok: false; error: string } {
  if (input.kind === 'fixed') {
    const rubles = input.fixedRubles
    if (rubles == null || !Number.isFinite(rubles) || rubles <= 0) {
      return { ok: false, error: 'Укажите сумму больше нуля' }
    }
    const amountKopecks = rublesToKopecks(rubles)
    if (amountKopecks <= 0) return { ok: false, error: 'Укажите сумму больше нуля' }
    return { ok: true, amountKopecks }
  }
  const rubles = parseRublesValue(input.fieldValue)
  if (rubles == null) {
    return { ok: false, error: 'В записи нет суммы для оплаты' }
  }
  if (rubles <= 0) {
    return { ok: false, error: 'Сумма в записи должна быть больше нуля' }
  }
  const amountKopecks = rublesToKopecks(rubles)
  if (amountKopecks <= 0) return { ok: false, error: 'Сумма в записи должна быть больше нуля' }
  return { ok: true, amountKopecks }
}

/** Полная сумма + режим → сколько списываем сейчас (с человекочитаемой ошибкой). */
export function resolveCharge(input: {
  amountKopecks: number
  mode: AppPaymentMode
  prepayPercent?: number
  prepayFixedRubles?: number
}): { ok: true; chargeKopecks: number; amountKopecks: number } | { ok: false; error: string } {
  const charged = chargeKopecks({
    amountKopecks: input.amountKopecks,
    mode: input.mode,
    prepayPercent: input.prepayPercent,
    prepayFixedKopecks: input.prepayFixedRubles != null
      ? rublesToKopecks(input.prepayFixedRubles)
      : undefined,
  })
  if (!charged.ok) return charged
  return { ok: true, chargeKopecks: charged.charge, amountKopecks: input.amountKopecks }
}

/** Шаблон описания: `{{title}}` → название записи. */
export function renderPayDescription(template: string, title: string): string {
  const safeTitle = title.trim() || 'запись'
  return template.replaceAll('{{title}}', safeTitle).trim().slice(0, 250) || `Оплата «${safeTitle}»`
}
