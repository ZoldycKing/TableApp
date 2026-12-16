import type { AppPaymentMode } from '@tableapp/schema'

/** Сколько списываем сейчас по режиму оплаты. */
export function chargeKopecks(input: {
  amountKopecks: number
  mode: AppPaymentMode
  prepayPercent?: number
  prepayFixedKopecks?: number
}): { ok: true; charge: number } | { ok: false; error: string } {
  const full = input.amountKopecks
  if (!Number.isInteger(full) || full <= 0) {
    return { ok: false, error: 'Укажите сумму больше нуля' }
  }
  if (input.mode === 'full') return { ok: true, charge: full }
  if (input.mode === 'prepay_percent') {
    const percent = input.prepayPercent
    if (!percent || percent < 1 || percent > 99) {
      return { ok: false, error: 'Для предоплаты укажите процент от 1 до 99' }
    }
    const charge = Math.max(1, Math.round((full * percent) / 100))
    if (charge >= full) return { ok: false, error: 'Предоплата должна быть меньше полной суммы' }
    return { ok: true, charge }
  }
  const fixed = input.prepayFixedKopecks
  if (!fixed || fixed <= 0) return { ok: false, error: 'Укажите сумму предоплаты' }
  if (fixed >= full) return { ok: false, error: 'Предоплата должна быть меньше полной суммы' }
  return { ok: true, charge: fixed }
}
