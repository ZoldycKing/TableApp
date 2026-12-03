/** Storefront / checkout / orders money: whole rubles, no kopecks (`740 ₽`). */
export function flowerMoney(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const amount = Math.round(value).toLocaleString('ru-RU').replace(/[\u00a0 ]/g, '\u00a0')
  return `${amount}\u00a0₽`
}
