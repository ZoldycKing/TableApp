/** Shared flower storefront cart / checkout helpers (client + server). */

export const FLOWER_ORDER_SLOTS = [
  '10–12',
  '12–14',
  '14–16',
  '16–18',
  '18–20',
] as const

export type FlowerOrderSlot = (typeof FLOWER_ORDER_SLOTS)[number]

export type FlowerCartLine = {
  bouquetId: string
  name: string
  qty: number
  price: number
  compositionText: string
}

export type FlowerCartPayload = {
  requestId: string
  items: FlowerCartLine[]
}

export const FLOWER_CARD_TEXT_MAX = 200

export function flowerOrderSlotsForDay(day: string, now = new Date()) {
  const today = calendarDayFromDate(now)
  if (!day || day > today) return FLOWER_ORDER_SLOTS.map(slot => ({ slot, disabled: false }))
  if (day < today) return FLOWER_ORDER_SLOTS.map(slot => ({ slot, disabled: true }))
  const hour = now.getHours()
  return FLOWER_ORDER_SLOTS.map(slot => {
    const end = Number(slot.split('–')[1] || 0)
    return { slot, disabled: !(end > hour) }
  })
}

export function calendarDayFromDate(date: Date) {
  const yyyy = date.getFullYear()
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  const dd = String(date.getDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

/** Demo / acceptance day pinned for visual runs. */
export const FLOWER_STOREFRONT_TODAY = '2026-12-03'

export function parseFlowerCart(raw: unknown): FlowerCartPayload {
  if (typeof raw !== 'string' || !raw.trim()) return { requestId: '', items: [] }
  try {
    const parsed = JSON.parse(raw) as { requestId?: string; items?: FlowerCartLine[] }
    const items = (parsed.items ?? []).flatMap(item => {
      if (!item?.bouquetId?.trim()) return []
      const qty = Math.round(Number(item.qty))
      const price = Number(item.price)
      if (!(qty > 0) || !Number.isFinite(price) || price < 0) return []
      return [{
        bouquetId: item.bouquetId.trim(),
        name: String(item.name || 'Букет').slice(0, 200),
        qty,
        price,
        compositionText: String(item.compositionText || '').slice(0, 400),
      }]
    })
    return { requestId: String(parsed.requestId || '').slice(0, 120), items }
  } catch {
    return { requestId: '', items: [] }
  }
}

export function serializeFlowerCart(cart: FlowerCartPayload) {
  return JSON.stringify({
    requestId: cart.requestId,
    items: cart.items.map(item => ({
      bouquetId: item.bouquetId,
      name: item.name,
      qty: item.qty,
      price: item.price,
      compositionText: item.compositionText,
    })),
  })
}

export function flowerCartTotal(items: readonly FlowerCartLine[]) {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0)
}

export function flowerCartPositionsWord(n: number) {
  const abs = Math.abs(Math.trunc(n)) % 100
  const dig = abs % 10
  if (abs > 10 && abs < 20) return 'букетов'
  if (dig === 1) return 'букет'
  if (dig >= 2 && dig <= 4) return 'букета'
  return 'букетов'
}

export function flowerOrderNumber(seq: number) {
  return `З-${String(1000 + Math.max(0, seq)).padStart(4, '0')}`
}

export type FlowerStorefrontCategory = 'all' | 'roses' | 'tulips' | 'mix' | 'budget'

export function flowerStorefrontCategoryMatch(
  category: FlowerStorefrontCategory,
  name: string,
  composition: string,
  price: number,
) {
  const hay = `${name} ${composition}`.toLocaleLowerCase('ru-RU')
  if (category === 'all') return true
  if (category === 'budget') return Number.isFinite(price) && price > 0 && price <= 1000
  if (category === 'roses') return /роз/.test(hay) && !/тюльпан|микс/.test(hay)
  if (category === 'tulips') return /тюльпан/.test(hay) && !/микс/.test(hay)
  if (category === 'mix') return /микс/.test(hay) || (/роз/.test(hay) && /тюльпан/.test(hay))
  return true
}
