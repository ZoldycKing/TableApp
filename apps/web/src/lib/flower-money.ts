/** Storefront / checkout / orders money: whole rubles, no kopecks (`740 ₽`). */
export function flowerMoney(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return `${Math.round(value).toLocaleString('ru-RU')} ₽`
}
