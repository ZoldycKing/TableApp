import {
  flowerCartLineKey,
  serializeFlowerCart,
  type FlowerCartLine,
  type FlowerCartLineKind,
  type FlowerCartPayload,
} from './flower-order-shared'

export type FlowerBasket = FlowerCartPayload

const key = (appId: string) => `tableapp-flower-basket:${appId}`
const eventName = 'tableapp-flower-basket'

export function emptyFlowerBasket(requestId = crypto.randomUUID()): FlowerBasket {
  return { requestId, items: [] }
}

/** In-memory empty baskets so repeated reads keep a stable requestId until written. */
const ephemeralEmpty = new Map<string, FlowerBasket>()

function emptyBasketFor(appId: string): FlowerBasket {
  const existing = ephemeralEmpty.get(appId)
  if (existing) return existing
  const next = emptyFlowerBasket()
  ephemeralEmpty.set(appId, next)
  return next
}

export function flowerBasketPayload(basket: FlowerBasket) {
  return serializeFlowerCart(basket)
}

function asLine(
  line: Omit<FlowerCartLine, 'qty'> & { qty?: number; bouquetId?: string },
): FlowerCartLine | null {
  const productId = String(line.productId || line.bouquetId || '').trim()
  if (!productId || productId.length > 100) return null
  const kind: FlowerCartLineKind = line.kind === 'flower' || line.kind === 'goods' || line.kind === 'bouquet'
    ? line.kind
    : 'bouquet'
  const price = Number(line.price)
  if (!Number.isFinite(price) || price < 0) return null
  return {
    productId,
    kind,
    name: String(line.name || (kind === 'bouquet' ? 'Букет' : 'Товар')).slice(0, 200),
    qty: Math.max(1, Math.trunc(line.qty ?? 1) || 1),
    price,
    compositionText: String(line.compositionText || '').slice(0, 400),
    bouquetId: kind === 'bouquet' ? productId : undefined,
  }
}

export function addFlowerBasketItem(
  basket: FlowerBasket,
  line: Omit<FlowerCartLine, 'qty'> & { qty?: number; bouquetId?: string },
  maxQty = 1000,
): FlowerBasket {
  const nextLine = asLine(line)
  if (!nextLine) return basket
  const ceiling = Math.max(0, Math.min(1000, Math.trunc(maxQty) || 0))
  const softCeiling = ceiling < 1 ? 20 : ceiling
  const add = Math.max(1, Math.trunc(line.qty ?? 1) || 1)
  const matchKey = flowerCartLineKey(nextLine)
  const current = basket.items.find(item => flowerCartLineKey(item) === matchKey)
  const items = current
    ? basket.items.map(item => flowerCartLineKey(item) === matchKey
      ? {
        ...item,
        name: nextLine.name || item.name,
        price: nextLine.price,
        compositionText: nextLine.compositionText || item.compositionText,
        qty: Math.min(softCeiling, item.qty + add),
      }
      : item)
    : [...basket.items, { ...nextLine, qty: Math.min(softCeiling, add) }].slice(0, 100)
  return { ...basket, items }
}

export function changeFlowerBasketQty(
  basket: FlowerBasket,
  productId: string,
  qty: number,
  maxQty = 1000,
  kind: FlowerCartLineKind = 'bouquet',
): FlowerBasket {
  const ceiling = Math.max(0, Math.min(1000, Math.trunc(maxQty) || 0))
  const softCeiling = ceiling < 1 ? 20 : ceiling
  const matchKey = flowerCartLineKey({ productId, kind })
  if (softCeiling < 1) return { ...basket, items: basket.items.filter(item => flowerCartLineKey(item) !== matchKey) }
  const next = Math.max(1, Math.min(softCeiling, Math.trunc(qty) || 1))
  return {
    ...basket,
    items: basket.items.map(item => flowerCartLineKey(item) === matchKey ? { ...item, qty: next } : item),
  }
}

export function removeFlowerBasketItem(
  basket: FlowerBasket,
  productId: string,
  kind: FlowerCartLineKind = 'bouquet',
): FlowerBasket {
  const matchKey = flowerCartLineKey({ productId, kind })
  return { ...basket, items: basket.items.filter(item => flowerCartLineKey(item) !== matchKey) }
}

function accept(value: Partial<FlowerBasket> | null): FlowerBasket | null {
  if (!value || typeof value.requestId !== 'string' || !/^[a-f0-9-]{36}$/i.test(value.requestId) || !Array.isArray(value.items)) return null
  const items = value.items.flatMap(item => {
    const parsed = asLine(item as FlowerCartLine)
    if (!parsed || !Number.isSafeInteger(parsed.qty) || parsed.qty < 1 || parsed.qty > 1000) return []
    return [parsed]
  })
  return { requestId: value.requestId, items: items.slice(0, 100) }
}

export function readFlowerBasket(appId: string): FlowerBasket {
  if (typeof window === 'undefined') return emptyFlowerBasket('00000000-0000-4000-8000-000000000000')
  try {
    const raw = window.sessionStorage.getItem(key(appId))
    if (!raw) return emptyBasketFor(appId)
    const parsed = accept(JSON.parse(raw) as Partial<FlowerBasket>)
    if (!parsed) return emptyBasketFor(appId)
    ephemeralEmpty.delete(appId)
    return parsed
  } catch {
    return emptyBasketFor(appId)
  }
}

export function writeFlowerBasket(appId: string, basket: FlowerBasket) {
  if (typeof window === 'undefined') return
  try {
    ephemeralEmpty.delete(appId)
    window.sessionStorage.setItem(key(appId), serializeFlowerCart(basket))
    window.dispatchEvent(new CustomEvent(eventName, { detail: { appId } }))
  } catch {
    /* ignore quota */
  }
}

export function clearFlowerBasket(appId: string) {
  writeFlowerBasket(appId, emptyFlowerBasket())
}

export function subscribeFlowerBasket(appId: string, onChange: () => void) {
  if (typeof window === 'undefined') return () => {}
  const handler = (event: Event) => {
    if (event instanceof CustomEvent && event.detail?.appId && event.detail.appId !== appId) return
    onChange()
  }
  const storage = (event: StorageEvent) => {
    if (event.key === key(appId)) onChange()
  }
  window.addEventListener(eventName, handler)
  window.addEventListener('storage', storage)
  return () => {
    window.removeEventListener(eventName, handler)
    window.removeEventListener('storage', storage)
  }
}
