/** Client helpers for «Продажа в зале» search, pins and ranking. */

export type FlowerSaleHallSort = 'frequent' | 'alpha' | 'stock'
export type FlowerSaleHallCategory = 'all' | 'flower' | 'green' | 'pack'

export function flowerSaleNormalizeQuery(value: string) {
  return value.toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').trim()
}

export function flowerSalePinsKey(appId: string) {
  return `flower-sale-pins:${appId}`
}

export function readFlowerSalePins(appId: string): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(flowerSalePinsKey(appId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((id): id is string => typeof id === 'string' && id.length > 0).slice(0, 24)
  } catch {
    return []
  }
}

export function writeFlowerSalePins(appId: string, ids: string[]) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(flowerSalePinsKey(appId), JSON.stringify(ids.slice(0, 24)))
  } catch {
    /* ignore quota */
  }
}

export function toggleFlowerSalePin(appId: string, itemId: string): string[] {
  const current = readFlowerSalePins(appId)
  const next = current.includes(itemId)
    ? current.filter(id => id !== itemId)
    : [itemId, ...current.filter(id => id !== itemId)]
  writeFlowerSalePins(appId, next)
  return next
}

export function flowerSaleMatchesQuery(name: string, barcode: string, query: string) {
  const q = flowerSaleNormalizeQuery(query)
  if (!q) return true
  const hay = flowerSaleNormalizeQuery(`${name} ${barcode}`)
  return hay.includes(q)
}

export function flowerSaleBarcodeMatch<T extends { barcode: string; itemId: string }>(tiles: T[], query: string) {
  const q = flowerSaleNormalizeQuery(query)
  if (!q) return undefined
  return tiles.find(tile => tile.barcode && flowerSaleNormalizeQuery(tile.barcode) === q)
}
