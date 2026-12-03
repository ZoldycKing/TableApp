import type { FlowerCartLine, FlowerCartPayload } from './flower-order-shared'
import { serializeFlowerCart } from './flower-order-shared'

export type FlowerBasket = FlowerCartPayload

const key = (appId: string) => `tableapp-flower-basket:${appId}`
const eventName = 'tableapp-flower-basket'

export function emptyFlowerBasket(requestId = crypto.randomUUID()): FlowerBasket {
  return { requestId, items: [] }
}

export function flowerBasketPayload(basket: FlowerBasket) {
  return serializeFlowerCart(basket)
}

export function addFlowerBasketItem(
  basket: FlowerBasket,
  line: Omit<FlowerCartLine, 'qty'> & { qty?: number },
  maxQty = 1000,
): FlowerBasket {
  if (!line.bouquetId || line.bouquetId.length > 100) return basket
  const ceiling = Math.max(0, Math.min(1000, Math.trunc(maxQty) || 0))
  // Preorder (available 0) still allows qty up to a soft cap.
  const softCeiling = ceiling < 1 ? 20 : ceiling
  const add = Math.max(1, Math.trunc(line.qty ?? 1) || 1)
  const current = basket.items.find(item => item.bouquetId === line.bouquetId)
  const items = current
    ? basket.items.map(item => item.bouquetId === line.bouquetId
      ? {
        ...item,
        name: line.name || item.name,
        price: line.price,
        compositionText: line.compositionText || item.compositionText,
        qty: Math.min(softCeiling, item.qty + add),
      }
      : item)
    : [...basket.items, {
      bouquetId: line.bouquetId,
      name: line.name,
      qty: Math.min(softCeiling, add),
      price: line.price,
      compositionText: line.compositionText,
    }].slice(0, 100)
  return { ...basket, items }
}

export function changeFlowerBasketQty(basket: FlowerBasket, bouquetId: string, qty: number, maxQty = 1000): FlowerBasket {
  const ceiling = Math.max(0, Math.min(1000, Math.trunc(maxQty) || 0))
  const softCeiling = ceiling < 1 ? 20 : ceiling
  if (softCeiling < 1) return { ...basket, items: basket.items.filter(item => item.bouquetId !== bouquetId) }
  const next = Math.max(1, Math.min(softCeiling, Math.trunc(qty) || 1))
  return {
    ...basket,
    items: basket.items.map(item => item.bouquetId === bouquetId ? { ...item, qty: next } : item),
  }
}

export function removeFlowerBasketItem(basket: FlowerBasket, bouquetId: string): FlowerBasket {
  return { ...basket, items: basket.items.filter(item => item.bouquetId !== bouquetId) }
}

function accept(value: Partial<FlowerBasket> | null): FlowerBasket | null {
  if (!value || typeof value.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(value.requestId) || !Array.isArray(value.items)) return null
  const items = value.items.flatMap(item => {
    if (!item || typeof item.bouquetId !== 'string' || !Number.isSafeInteger(item.qty) || item.qty < 1 || item.qty > 1000) return []
    const price = Number(item.price)
    if (!Number.isFinite(price) || price < 0) return []
    return [{
      bouquetId: item.bouquetId,
      name: String(item.name || 'Букет').slice(0, 200),
      qty: item.qty,
      price,
      compositionText: String(item.compositionText || '').slice(0, 400),
    }]
  })
  return { requestId: value.requestId, items: items.slice(0, 100) }
}

export function readFlowerBasket(appId: string): FlowerBasket {
  if (typeof sessionStorage === 'undefined') return emptyFlowerBasket('pending')
  const stored = sessionStorage.getItem(key(appId))
  try {
    const parsed = accept(stored ? JSON.parse(stored) as Partial<FlowerBasket> : null)
    if (parsed) return parsed
  } catch { /* replace */ }
  const basket = emptyFlowerBasket()
  sessionStorage.setItem(key(appId), JSON.stringify(basket))
  return basket
}

export function writeFlowerBasket(appId: string, basket: FlowerBasket) {
  if (typeof sessionStorage === 'undefined') return
  sessionStorage.setItem(key(appId), JSON.stringify(basket))
  window.dispatchEvent(new CustomEvent(eventName, { detail: appId }))
}

export function clearFlowerBasket(appId: string) {
  writeFlowerBasket(appId, emptyFlowerBasket())
}

export function subscribeFlowerBasket(appId: string, listener: () => void) {
  if (typeof window === 'undefined') return () => undefined
  const onCustom = (event: Event) => { if ((event as CustomEvent<string>).detail === appId) listener() }
  const onStorage = (event: StorageEvent) => { if (event.key === key(appId)) listener() }
  window.addEventListener(eventName, onCustom)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(eventName, onCustom); window.removeEventListener('storage', onStorage) }
}
