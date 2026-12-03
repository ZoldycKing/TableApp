/** Client helpers for «Продажа в зале» search, pins and ranking. */
import { flowerCatalogCategoryByName, flowerCatalogCategoryNameForArt, type FlowerCatalogCategory } from './flower-catalog-shared'

export type FlowerSaleHallSort = 'frequent' | 'alpha' | 'stock'
export type FlowerSaleHallCategory = 'all' | 'flower' | 'green' | 'pack' | `cat:${string}`

export type FlowerSaleHallTile = {
  stock: number
  kind: 'flower' | 'green' | 'pack' | 'unknown'
  catalogCategory?: string
  artKey?: string
}

export type FlowerSaleHallChip = { id: FlowerSaleHallCategory; label: string; count: number }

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

/** Goods category of a stock row: explicit «Категория витрины» first, then an artKey guess. */
export function flowerSaleGoodsCategory(
  tile: Pick<FlowerSaleHallTile, 'catalogCategory' | 'artKey'>,
  categories: readonly FlowerCatalogCategory[],
) {
  const goods = categories.filter(category => category.kind === 'goods' && !category.hidden)
  return flowerCatalogCategoryByName(goods, tile.catalogCategory)
    ?? flowerCatalogCategoryByName(goods, flowerCatalogCategoryNameForArt(tile.artKey))
}

export function flowerSaleGoodsCategoryId(category: FlowerSaleHallCategory) {
  return category.startsWith('cat:') ? category.slice(4) : null
}

/** Whether a stock row belongs under the active hall chip. */
export function flowerSaleTileInCategory(
  tile: FlowerSaleHallTile,
  category: FlowerSaleHallCategory,
  categories: readonly FlowerCatalogCategory[],
) {
  if (category === 'all') return true
  const goods = flowerSaleGoodsCategory(tile, categories)
  const goodsId = flowerSaleGoodsCategoryId(category)
  if (goodsId) return goods?.id === goodsId
  if (goods) return false
  if (category === 'flower') return tile.kind === 'flower'
  if (category === 'green') return tile.kind === 'green'
  return tile.kind === 'pack'
}

/** Все · Цветы · Зелень · goods categories with rows · Упаковка (pack without a goods category). */
export function flowerSaleHallChips(
  tiles: readonly FlowerSaleHallTile[],
  categories: readonly FlowerCatalogCategory[],
  options: { showOutOfStock: boolean },
): FlowerSaleHallChip[] {
  const shown = options.showOutOfStock ? tiles : tiles.filter(tile => tile.stock > 0)
  const count = (category: FlowerSaleHallCategory) => tiles.filter(tile => flowerSaleTileInCategory(tile, category, categories)).length
  const chips: FlowerSaleHallChip[] = [
    { id: 'all', label: 'Все', count: tiles.length },
    { id: 'flower', label: 'Цветы', count: count('flower') },
    { id: 'green', label: 'Зелень', count: count('green') },
  ]
  for (const category of categories) {
    if (category.kind !== 'goods' || category.hidden) continue
    const id: FlowerSaleHallCategory = `cat:${category.id}`
    if (!shown.some(tile => flowerSaleTileInCategory(tile, id, categories))) continue
    chips.push({ id, label: category.name, count: count(id) })
  }
  const pack = count('pack')
  if (pack > 0) chips.push({ id: 'pack', label: 'Упаковка', count: pack })
  return chips
}
