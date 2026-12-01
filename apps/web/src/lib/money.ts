/** Shared RUB formatting for cabinets and forms. */

export function formatMoney(value: number) {
  if (!Number.isFinite(value) || value <= 0) return '—'
  return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(value)
}

/** Like formatMoney, but shows «0 ₽» for zero instead of «—». */
export function formatMoneyOrZero(value: number) {
  if (!Number.isFinite(value) || value < 0) return '—'
  if (value === 0) {
    return new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(0)
  }
  return formatMoney(value)
}
