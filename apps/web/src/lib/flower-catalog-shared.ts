/** Catalog categories / product kinds for flower storefront + hall. */

export type FlowerCatalogKind = 'bouquets' | 'flowers' | 'goods'

export type FlowerCatalogCategory = {
  id: string
  name: string
  kind: FlowerCatalogKind
  sort: number
  hidden: boolean
}

export type FlowerCatalogProduct = {
  id: string
  name: string
  categoryId: string
  kind: 'flower' | 'goods' | 'bouquet'
  price: number
  cost: number
  stock: number
  description: string
  artKey: string
  visible: boolean
  /** Linked bouquet or nomenclature row when kind is bouquet/flower */
  sourceId: string
  compositionText?: string
  available?: number
}

export const FLOWER_CATALOG_BUILTIN: FlowerCatalogCategory[] = [
  { id: 'cat_bouquets', name: 'Букеты', kind: 'bouquets', sort: 0, hidden: false },
  { id: 'cat_flowers', name: 'Цветы', kind: 'flowers', sort: 1, hidden: false },
  { id: 'cat_candles', name: 'Свечи', kind: 'goods', sort: 2, hidden: false },
  { id: 'cat_mugs', name: 'Кружки', kind: 'goods', sort: 3, hidden: false },
  { id: 'cat_toys', name: 'Игрушки', kind: 'goods', sort: 4, hidden: false },
  { id: 'cat_sweets', name: 'Сладости', kind: 'goods', sort: 5, hidden: false },
  { id: 'cat_cards', name: 'Открытки', kind: 'goods', sort: 6, hidden: false },
  { id: 'cat_balloons', name: 'Шары', kind: 'goods', sort: 7, hidden: false },
  { id: 'cat_vases', name: 'Вазы', kind: 'goods', sort: 8, hidden: false },
  { id: 'cat_greens', name: 'Зелень', kind: 'goods', sort: 9, hidden: true },
  { id: 'cat_packaging', name: 'Упаковка', kind: 'goods', sort: 10, hidden: true },
]

export function normalizeFlowerCatalogCategories(raw: unknown): FlowerCatalogCategory[] {
  if (!Array.isArray(raw) || !raw.length) return FLOWER_CATALOG_BUILTIN
  const parsed = raw.flatMap((row, index) => {
    if (!row || typeof row !== 'object') return []
    const item = row as Partial<FlowerCatalogCategory>
    const kind = item.kind === 'bouquets' || item.kind === 'flowers' || item.kind === 'goods' ? item.kind : 'goods'
    const name = String(item.name || '').trim().slice(0, 80)
    if (!name) return []
    return [{
      id: String(item.id || `cat_${index}`).slice(0, 40),
      name,
      kind,
      sort: Number.isFinite(Number(item.sort)) ? Number(item.sort) : index,
      hidden: Boolean(item.hidden),
    } satisfies FlowerCatalogCategory]
  })
  return parsed.length ? parsed.sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'ru')) : FLOWER_CATALOG_BUILTIN
}

export function flowerCatalogVisibleCategories(
  categories: readonly FlowerCatalogCategory[],
  counts: Record<string, number>,
) {
  return categories.filter(category => !category.hidden && (counts[category.id] ?? 0) > 0)
}

export function flowerCatalogArtKeys() {
  return [
    'candle', 'mug', 'teddy', 'sweets', 'card', 'balloon', 'vase',
    'rose', 'tulip', 'chrys', 'mix', 'gift',
  ] as const
}

export type FlowerCatalogArtKey = ReturnType<typeof flowerCatalogArtKeys>[number]

export function flowerCatalogGuessArt(name: string, fallback: FlowerCatalogArtKey = 'gift'): FlowerCatalogArtKey {
  const hay = name.toLocaleLowerCase('ru-RU')
  if (/свеч/.test(hay)) return 'candle'
  if (/кружк|чашк/.test(hay)) return 'mug'
  if (/мишк|игруш|зай/.test(hay)) return 'teddy'
  if (/конфет|шоколад|слад|леден/.test(hay)) return 'sweets'
  if (/открытк|карт/.test(hay)) return 'card'
  if (/шар/.test(hay)) return 'balloon'
  if (/ваз/.test(hay)) return 'vase'
  if (/роз/.test(hay)) return 'rose'
  if (/тюльпан/.test(hay)) return 'tulip'
  if (/хризантем/.test(hay)) return 'chrys'
  if (/микс|букет/.test(hay)) return 'mix'
  return fallback
}

export const FLOWER_CATALOG_ART_LABELS: Record<FlowerCatalogArtKey, string> = {
  candle: 'Свеча',
  mug: 'Кружка',
  teddy: 'Игрушка',
  sweets: 'Сладости',
  card: 'Открытка',
  balloon: 'Шар',
  vase: 'Ваза',
  rose: 'Роза',
  tulip: 'Тюльпан',
  chrys: 'Хризантема',
  mix: 'Микс',
  gift: 'Подарок',
}

const ART_CATEGORY_NAME: Record<string, string> = {
  candle: 'Свечи',
  mug: 'Кружки',
  teddy: 'Игрушки',
  sweets: 'Сладости',
  card: 'Открытки',
  balloon: 'Шары',
  vase: 'Вазы',
}

export function flowerCatalogCategoryNameForArt(artKey: string | undefined) {
  return ART_CATEGORY_NAME[(artKey ?? '').trim()] ?? ''
}

export function flowerCatalogArtForCategoryName(name: string | undefined) {
  const needle = (name ?? '').trim().toLocaleLowerCase('ru-RU')
  if (!needle) return ''
  return Object.entries(ART_CATEGORY_NAME).find(([, label]) => label.toLocaleLowerCase('ru-RU') === needle)?.[0] ?? ''
}

export function flowerCatalogCategoryByName(categories: readonly FlowerCatalogCategory[], name: string | undefined) {
  const needle = (name ?? '').trim().toLocaleLowerCase('ru-RU')
  if (!needle) return undefined
  return categories.find(category => category.name.trim().toLocaleLowerCase('ru-RU') === needle)
}

export type FlowerCatalogStockKind = 'flower' | 'green' | 'pack' | 'unknown'

const STOCK_KIND_CATEGORY: Record<Exclude<FlowerCatalogStockKind, 'unknown'>, { id: string; name: string }> = {
  flower: { id: 'cat_flowers', name: 'Цветы' },
  green: { id: 'cat_greens', name: 'Зелень' },
  pack: { id: 'cat_packaging', name: 'Упаковка' },
}

/** Stock type (Цветок / Зелень / Упаковка) → default catalog category when «Категория витрины» is empty. */
export function flowerCatalogStockKind(
  typeId: string | undefined,
  types: { flower?: string; green?: string; pack?: string },
): FlowerCatalogStockKind {
  const id = (typeId ?? '').trim()
  if (!id) return 'unknown'
  if (id === types.flower) return 'flower'
  if (id === types.green) return 'green'
  if (id === types.pack) return 'pack'
  return 'unknown'
}

/**
 * Explicit «Категория витрины» first, then a goods artKey guess, then the stock type
 * (flower → Цветы, greenery → Зелень, packaging → Упаковка).
 */
export function flowerCatalogResolveCategory(
  row: { categoryName?: string; artKey?: string; stockKind?: FlowerCatalogStockKind },
  categories: readonly FlowerCatalogCategory[],
) {
  const explicit = flowerCatalogCategoryByName(categories, row.categoryName)
    ?? flowerCatalogCategoryByName(categories, flowerCatalogCategoryNameForArt(row.artKey))
  if (explicit || !row.stockKind || row.stockKind === 'unknown') return explicit
  const fallback = STOCK_KIND_CATEGORY[row.stockKind]
  return categories.find(category => category.id === fallback.id)
    ?? flowerCatalogCategoryByName(categories, fallback.name)
    ?? FLOWER_CATALOG_BUILTIN.find(category => category.id === fallback.id)
}
