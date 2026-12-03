/** Shared flower storefront cart / checkout helpers (client + server). */

import {
  FLOWER_DELIVERY_DEFAULT,
  flowerDeliverySlotByLabel,
  flowerDeliverySlotLabel,
  flowerDeliverySlotsForDay,
  normalizeFlowerDelivery,
  type FlowerDeliveryConfig,
  type FlowerDeliverySlot,
} from './flower-delivery'

export {
  FLOWER_DELIVERY_DEFAULT,
  flowerDeliverySlotByLabel,
  flowerDeliverySlotLabel,
  flowerDeliverySlotsForDay,
  normalizeFlowerDelivery,
}
export type { FlowerDeliveryConfig, FlowerDeliverySlot }

/** @deprecated Prefer configured delivery slots from app.flower.delivery. */
export const FLOWER_ORDER_SLOTS = [
  '09:00–11:00',
  '11:00–14:00',
  '14:00–18:00',
  '18:00–21:00',
  'В течение 2 часов',
] as const

export type FlowerOrderSlot = string

export type FlowerCartLineKind = 'bouquet' | 'flower' | 'goods'

export type FlowerCartLine = {
  /** Stable line id: bouquet / item / product row id */
  productId: string
  kind: FlowerCartLineKind
  name: string
  qty: number
  price: number
  compositionText: string
  /** Legacy alias kept for older baskets / orders */
  bouquetId?: string
}

export type FlowerCartOccasion = {
  title: string
  date: string
}

export type FlowerCartPayload = {
  requestId: string
  items: FlowerCartLine[]
  /** Optional memorable date from checkout «Запомнить повод». */
  occasion?: FlowerCartOccasion
}

export const FLOWER_CARD_TEXT_MAX = 200

function lineId(item: { productId?: string; bouquetId?: string }) {
  return String(item.productId || item.bouquetId || '').trim()
}

function lineKind(raw: unknown): FlowerCartLineKind {
  return raw === 'flower' || raw === 'goods' || raw === 'bouquet' ? raw : 'bouquet'
}

export function flowerOrderSlotsForDay(
  day: string,
  now = new Date(),
  config: FlowerDeliveryConfig = FLOWER_DELIVERY_DEFAULT,
) {
  const today = calendarDayFromDate(now)
  return flowerDeliverySlotsForDay(config, day, { now, today }).map(entry => ({
    slot: flowerDeliverySlotLabel(entry.slot),
    slotId: entry.slot.id,
    price: entry.slot.price,
    disabled: entry.disabled,
    reason: entry.reason,
    express: Boolean(entry.slot.express),
  }))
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
    const parsed = JSON.parse(raw) as {
      requestId?: string
      items?: Array<Partial<FlowerCartLine> & { bouquetId?: string }>
      occasion?: { title?: string; date?: string }
    }
    const items = (parsed.items ?? []).flatMap(item => {
      const id = lineId(item)
      if (!id) return []
      const qty = Math.round(Number(item.qty))
      const price = Number(item.price)
      if (!(qty > 0) || !Number.isFinite(price) || price < 0) return []
      const kind = lineKind(item.kind)
      return [{
        productId: id.slice(0, 100),
        kind,
        name: String(item.name || (kind === 'bouquet' ? 'Букет' : 'Товар')).slice(0, 200),
        qty,
        price,
        compositionText: String(item.compositionText || '').slice(0, 400),
        bouquetId: kind === 'bouquet' ? id.slice(0, 100) : undefined,
      }]
    })
    const occasionTitle = String(parsed.occasion?.title || '').trim()
    const occasionDate = String(parsed.occasion?.date || '').trim()
    return {
      requestId: String(parsed.requestId || '').slice(0, 120),
      items,
      ...(occasionTitle && occasionDate ? { occasion: { title: occasionTitle.slice(0, 120), date: occasionDate.slice(0, 10) } } : {}),
    }
  } catch {
    return { requestId: '', items: [] }
  }
}

export function serializeFlowerCart(cart: FlowerCartPayload) {
  return JSON.stringify({
    requestId: cart.requestId,
    items: cart.items.map(item => ({
      productId: item.productId,
      kind: item.kind,
      name: item.name,
      qty: item.qty,
      price: item.price,
      compositionText: item.compositionText,
      ...(item.kind === 'bouquet' ? { bouquetId: item.productId } : {}),
    })),
    ...(cart.occasion ? { occasion: cart.occasion } : {}),
  })
}

export function flowerCartTotal(items: readonly FlowerCartLine[]) {
  return items.reduce((sum, item) => sum + item.price * item.qty, 0)
}

export function flowerCartPositionsWord(n: number) {
  const abs = Math.abs(Math.trunc(n)) % 100
  const dig = abs % 10
  if (abs > 10 && abs < 20) return 'позиций'
  if (dig === 1) return 'позиция'
  if (dig >= 2 && dig <= 4) return 'позиции'
  return 'позиций'
}

export function flowerOrderNumber(seq: number) {
  return `З-${String(1000 + Math.max(0, seq)).padStart(4, '0')}`
}

/** @deprecated Prefer owner catalog category ids. */
export type FlowerStorefrontCategory = 'all' | 'roses' | 'tulips' | 'mix' | 'budget' | string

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

export function flowerCartLineKey(line: Pick<FlowerCartLine, 'productId' | 'kind'>) {
  return `${line.kind}:${line.productId}`
}
