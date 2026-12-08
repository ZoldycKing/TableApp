'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2, AppV2Node, AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { BuilderV2DataPage, BuilderV2ReadScope } from '@/lib/builder-v2-data-types'
import { BuilderV2DataNode } from './data-node'
import { useBuilderV2NodeData } from './use-data'
import {
  flowerBouquetClientCompositionText,
  parseFlowerBouquetLines,
} from '@/lib/flower-bouquet-shared'
import {
  addFlowerBasketItem,
  changeFlowerBasketQty,
  readFlowerBasket,
  removeFlowerBasketItem,
  subscribeFlowerBasket,
  writeFlowerBasket,
  type FlowerBasket,
} from '@/lib/flower-basket'
import {
  flowerCatalogGuessArt,
  flowerCatalogVisibleCategories,
  normalizeFlowerCatalogCategories,
  type FlowerCatalogCategory,
} from '@/lib/flower-catalog-shared'
import {
  FLOWER_STOREFRONT_TODAY,
  flowerCartLineKey,
  flowerCartPositionsWord,
  flowerCartTotal,
  flowerStorefrontCategoryMatch,
  normalizeFlowerDelivery,
  type FlowerCartLine,
  type FlowerCartLineKind,
  type FlowerStorefrontCategory,
} from '@/lib/flower-order-shared'
import {
  FLOWER_OCCASIONS,
  FLOWER_PRICE_PRESETS,
  flowerDayBouquetActive,
  flowerPricePresetMatch,
  flowerStorefrontDeadlineLine,
  parseFlowerOccasionIds,
  type FlowerOccasionId,
} from '@/lib/flower-extras-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { flowerGlyphForComposition, type FlowerGlyph } from '@/lib/flower-glyph'
import { flowerMoney } from '@/lib/flower-money'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import { ShopQtyStepper } from './shop-storefront'
import { FlowerBouquetArt } from './flower-bouquet-art'
import { FlowerClientHeader } from './flower-client-chrome'
import { FlowerGoodsArt } from './flower-goods-art'
import ui from './view.module.css'

export { FLOWER_STOREFRONT_TODAY }

type FlowerConfig = NonNullable<AppV2['flower']>

const BOUQUET_FILTERS: { id: FlowerStorefrontCategory; label: string }[] = [
  { id: 'roses', label: 'Розы' },
  { id: 'tulips', label: 'Тюльпаны' },
  { id: 'mix', label: 'Микс' },
  { id: 'budget', label: 'Недорого' },
]

const STEM_ART_KEYS = new Set(['rose', 'tulip', 'chrys', 'mix'])
const UPSELL_ART_KEYS = new Set(['candle', 'sweets', 'teddy', 'card'])
const UPSELL_CATEGORY = /свеч|сладост|игруш|открытк/i
const UPSELL_LIMIT = 6
const ITEM_PAGES_LIMIT = 600
const DEFAULT_MAX_QTY = 20

type StorefrontRow = AppV2Record & { display?: Record<string, string> }

const ART_CATEGORY_NAME: Record<string, string> = {
  candle: 'Свечи',
  mug: 'Кружки',
  teddy: 'Игрушки',
  sweets: 'Сладости',
  card: 'Открытки',
  balloon: 'Шары',
  vase: 'Вазы',
}

type StorefrontProduct = {
  id: string
  kind: FlowerCartLineKind
  name: string
  price: number
  available: number
  categoryId: string
  categoryName: string
  composition: string
  description: string
  artKey: string
  occasions: FlowerOccasionId[]
  dayBouquet: boolean
  basePrice: number | null
}

function useFlowerBasket(appId: string) {
  const [basket, setBasket] = useState<FlowerBasket>({ requestId: '', items: [] })
  useEffect(() => {
    setBasket(readFlowerBasket(appId))
    return subscribeFlowerBasket(appId, () => setBasket(readFlowerBasket(appId)))
  }, [appId])
  const update = (next: FlowerBasket) => {
    writeFlowerBasket(appId, next)
    setBasket(next)
  }
  return { basket, update }
}

function stripPackagingWords(text: string) {
  return text
    .split(',')
    .map(part => part.trim())
    .filter(part => {
      if (!part) return false
      const lower = part.toLocaleLowerCase('ru-RU')
      return !/лент|крафт|бумаг|упаков|короб|пленк|пакет/.test(lower)
    })
    .join(', ')
}

function bouquetClientLine(row: AppV2Record, flower: FlowerConfig) {
  if (!flower.bouquetCompositionFieldId) return ''
  const lines = parseFlowerBouquetLines(row.values[flower.bouquetCompositionFieldId])
  const fromLines = flowerBouquetClientCompositionText(lines)
  if (fromLines) return fromLines
  const raw = flower.bouquetCompositionTextFieldId
    ? String(row.values[flower.bouquetCompositionTextFieldId] ?? '')
    : ''
  return stripPackagingWords(raw)
}

function bouquetPrice(row: AppV2Record, flower: FlowerConfig) {
  if (!flower.bouquetPriceFieldId) return 0
  const price = Number(row.values[flower.bouquetPriceFieldId])
  return Number.isFinite(price) && price >= 0 ? price : 0
}

function bouquetAvailable(row: AppV2Record, flower: FlowerConfig) {
  if (!flower.bouquetAvailableFieldId) return 0
  const available = Number(row.values[flower.bouquetAvailableFieldId])
  return Number.isFinite(available) ? Math.max(0, Math.trunc(available)) : 0
}

function bouquetName(row: AppV2Record, flower: FlowerConfig) {
  if (!flower.bouquetNameFieldId) return 'Букет'
  return String(row.values[flower.bouquetNameFieldId] ?? '').trim() || 'Букет'
}

function itemText(row: StorefrontRow, fieldId: string | undefined) {
  if (!fieldId) return ''
  const shown = row.display?.[fieldId]
  if (shown && shown.trim()) return shown.trim()
  const value = row.values[fieldId]
  return value == null ? '' : String(value).trim()
}

function itemRetailPrice(row: AppV2Record, flower: FlowerConfig) {
  if (!flower.itemRetailPriceFieldId) return 0
  const price = Number(row.values[flower.itemRetailPriceFieldId])
  return Number.isFinite(price) && price > 0 ? price : 0
}

function itemAvailable(row: AppV2Record, flower: FlowerConfig) {
  const value = row.values[flower.itemStockFieldId]
  // Public ACL may omit computed stock (needs batches); missing ≠ sold out.
  if (value == null || value === '') return DEFAULT_MAX_QTY
  const stock = Number(value)
  return Number.isFinite(stock) ? Math.max(0, Math.trunc(stock)) : DEFAULT_MAX_QTY
}

function itemStorefrontVisible(row: AppV2Record, flower: FlowerConfig, price: number) {
  if (price <= 0) return false
  const fieldId = flower.itemStorefrontVisibleFieldId
  if (!fieldId) return true
  const value = row.values[fieldId]
  if (value === true) return true
  if (value === false) return false
  return true
}

function maxQtyForAvailable(available: number) {
  return available > 0 ? available : DEFAULT_MAX_QTY
}

function productKey(product: Pick<StorefrontProduct, 'id' | 'kind'>) {
  return flowerCartLineKey({ productId: product.id, kind: product.kind })
}

function categoryByName(categories: readonly FlowerCatalogCategory[], name: string) {
  const needle = name.trim().toLocaleLowerCase('ru-RU')
  if (!needle) return undefined
  return categories.find(category => category.name.trim().toLocaleLowerCase('ru-RU') === needle)
}

function buildProducts(
  flower: FlowerConfig,
  categories: readonly FlowerCatalogCategory[],
  bouquetRows: readonly AppV2Record[],
  goodsRows: readonly StorefrontRow[],
  zeroMode: 'hide' | 'preorder',
): StorefrontProduct[] {
  const bouquetCategory = categories.find(category => category.kind === 'bouquets')
  const flowerCategory = categories.find(category => category.kind === 'flowers')
  const products: StorefrontProduct[] = []

  if (!bouquetCategory?.hidden) {
    for (const row of bouquetRows) {
      const available = bouquetAvailable(row, flower)
      if (available <= 0 && zeroMode === 'hide') continue
      const dayRaw = flower.bouquetDayDateFieldId ? row.values[flower.bouquetDayDateFieldId] : ''
      const dayBouquet = flowerDayBouquetActive(dayRaw as string, FLOWER_TODAY_DAY)
      const baseRaw = flower.bouquetBasePriceFieldId ? Number(row.values[flower.bouquetBasePriceFieldId]) : NaN
      products.push({
        id: row.id,
        kind: 'bouquet',
        name: bouquetName(row, flower),
        price: bouquetPrice(row, flower),
        available,
        categoryId: bouquetCategory?.id ?? '',
        categoryName: bouquetCategory?.name ?? '',
        composition: bouquetClientLine(row, flower),
        description: '',
        artKey: '',
        occasions: flower.bouquetOccasionsFieldId
          ? parseFlowerOccasionIds(row.values[flower.bouquetOccasionsFieldId])
          : [],
        dayBouquet,
        basePrice: dayBouquet && Number.isFinite(baseRaw) && baseRaw > 0 ? baseRaw : null,
      })
    }
  }

  for (const row of goodsRows) {
    const price = itemRetailPrice(row, flower)
    if (!itemStorefrontVisible(row, flower, price)) continue
    const available = itemAvailable(row, flower)
    if (available <= 0 && zeroMode === 'hide') continue
    const name = itemText(row, flower.itemNameFieldId)
    if (!name) continue
    const artKey = itemText(row, flower.itemArtKeyFieldId)
    const matched = categoryByName(categories, itemText(row, flower.itemCatalogCategoryFieldId))
      ?? categoryByName(categories, ART_CATEGORY_NAME[artKey] ?? '')
    const isStem = String(row.values[flower.itemTypeFieldId] ?? '') === flower.typeFlower || STEM_ART_KEYS.has(artKey)
    const category = matched ?? (isStem ? flowerCategory : undefined)
    if (category?.hidden) continue
    const kind: FlowerCartLineKind = category?.kind === 'flowers' || (!category && isStem) ? 'flower' : 'goods'
    products.push({
      id: row.id,
      kind,
      name,
      price,
      available,
      categoryId: category?.id ?? '',
      categoryName: category?.name ?? '',
      composition: '',
      description: itemText(row, flower.itemDescriptionFieldId),
      artKey,
      occasions: [],
      dayBouquet: false,
      basePrice: null,
    })
  }
  return products
}

function isUpsellProduct(product: StorefrontProduct) {
  return product.kind === 'goods' && (UPSELL_ART_KEYS.has(product.artKey) || UPSELL_CATEGORY.test(product.categoryName))
}

function FlowerProductThumb({
  kind,
  name,
  composition = '',
  artKey = '',
  size = 'card',
}: {
  kind: FlowerCartLineKind
  name: string
  composition?: string
  artKey?: string
  size?: 'card' | 'detail' | 'line'
}) {
  if (kind === 'bouquet') {
    return <FlowerBouquetArt glyph={flowerGlyphForComposition(name, composition)} size={size} />
  }
  const key = artKey || flowerCatalogGuessArt(name, kind === 'flower' ? 'rose' : 'gift')
  if (STEM_ART_KEYS.has(key)) {
    const glyph: FlowerGlyph = { key: key as FlowerGlyph['key'], icon: key === 'mix' ? 'plant' : 'flower' }
    return <FlowerBouquetArt glyph={glyph} size={size} />
  }
  return (
    <span className={ui.flowerStorefrontThumb} data-art="" data-size={size} aria-hidden>
      <FlowerGoodsArt artKey={key} title={name} />
    </span>
  )
}

function FlowerCardStepper({
  name,
  qty,
  max,
  onChange,
  onRemove,
}: {
  name: string
  qty: number
  max: number
  onChange: (qty: number) => void
  onRemove: () => void
}) {
  return (
    <div className={ui.flowerStorefrontCardStepper}>
      <ShopQtyStepper
        name={name}
        qty={qty}
        max={max}
        onChange={next => {
          if (next < 1) onRemove()
          else onChange(next)
        }}
      />
    </div>
  )
}

export function FlowerStorefrontLive({
  app,
  node,
  table,
  live,
  scope,
  onCheckout,
  onHome,
}: {
  app: AppV2
  node: Extract<AppV2Node, { type: 'collection' }>
  table?: BuilderV2Table
  live: boolean
  scope?: BuilderV2ReadScope
  onCheckout: () => void
  onHome?: () => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<BuilderV2DataPage | undefined>()
  const [pending, setPending] = useState(false)
  const itemsTableId = app.flower?.itemsTableId
  const itemsNode = useMemo(() => {
    if (!itemsTableId) return undefined
    const screenId = scope?.screenId
    const screenRootIds = screenId ? new Set(app.screens.find(screen => screen.id === screenId)?.rootIds ?? []) : null
    const collections = app.nodes.filter((entry): entry is Extract<AppV2Node, { type: 'collection' }> => {
      if (entry.type !== 'collection') return false
      const source = app.sources.find(item => item.id === entry.sourceId)
      return Boolean(source && source.tableId === itemsTableId && !source.screenTableId)
    })
    // Prefer a collection mounted on the current screen (data ACL requires screen membership).
    const onScreen = screenRootIds
      ? collections.find(entry => screenRootIds.has(entry.id) || entry.name === 'Товары витрины')
      : undefined
    return onScreen
      ?? collections.find(entry => entry.name === 'Товары витрины')
      ?? collections.find(entry => entry.layout === 'list')
      ?? collections[0]
  }, [app.nodes, app.sources, app.screens, itemsTableId, scope?.screenId])
  const goods = useBuilderV2NodeData(app, itemsNode ?? node, live && Boolean(itemsNode), '', scope)
  const goodsNext = goods.page?.next
  const goodsLoaded = goods.page?.rows.length ?? 0
  const goodsBusy = goods.loading
  const goodsFailed = Boolean(goods.error) || goods.stale
  const loadMoreGoods = goods.loadMore
  useEffect(() => {
    if (!live || !itemsNode || !goodsNext || goodsBusy || goodsFailed || goodsLoaded >= ITEM_PAGES_LIMIT) return
    void loadMoreGoods()
  }, [live, itemsNode, goodsNext, goodsBusy, goodsFailed, goodsLoaded, loadMoreGoods])
  return (
    <BuilderV2DataNode
      app={app}
      node={node}
      live={live}
      scope={scope}
      table={table}
      heading={false}
      shell
      searchValue={search}
      onSearchChange={setSearch}
      onPage={(next, loading) => {
        setPage(next)
        setPending(loading)
      }}
    >
      {data => (
        <FlowerStorefrontShell
          app={app}
          rows={data?.rows ?? page?.rows ?? []}
          goodsRows={goods.page?.rows}
          loading={pending && !(data?.rows.length || page?.rows.length)}
          onCheckout={onCheckout}
          onHome={onHome}
        />
      )}
    </BuilderV2DataNode>
  )
}

export function FlowerStorefrontShell({
  app,
  rows,
  goodsRows,
  loading,
  onCheckout,
  onHome,
}: {
  app: AppV2
  rows: readonly AppV2Record[]
  goodsRows?: readonly StorefrontRow[]
  loading?: boolean
  onCheckout: () => void
  onHome?: () => void
}) {
  const flower = app.flower
  const { basket, update } = useFlowerBasket(app.id)
  const [category, setCategory] = useState('all')
  const [bouquetFilter, setBouquetFilter] = useState<FlowerStorefrontCategory | ''>('')
  const [occasion, setOccasion] = useState<FlowerOccasionId | ''>('')
  const [pricePreset, setPricePreset] = useState('all')
  const [priceOpen, setPriceOpen] = useState(false)
  const priceBtn = useRef<HTMLButtonElement>(null)
  const [detailKey, setDetailKey] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [desktop, setDesktop] = useState(false)

  useEffect(() => {
    setMounted(true)
    const mq = window.matchMedia('(min-width: 900px)')
    const sync = () => setDesktop(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  const zeroMode = flower?.zeroAvailableMode === 'hide' ? 'hide' : 'preorder'
  const categories = useMemo(() => normalizeFlowerCatalogCategories(flower?.catalogCategories), [flower?.catalogCategories])
  const products = useMemo(
    () => (flower ? buildProducts(flower, categories, rows, goodsRows ?? [], zeroMode) : []),
    [flower, categories, rows, goodsRows, zeroMode],
  )
  const visibleCategories = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const product of products) {
      if (product.categoryId) counts[product.categoryId] = (counts[product.categoryId] ?? 0) + 1
    }
    return flowerCatalogVisibleCategories(categories, counts)
  }, [categories, products])
  const activeCategory = visibleCategories.find(item => item.id === category)
  const activeId = activeCategory?.id ?? 'all'
  const bouquetFilterOn = activeCategory?.kind === 'bouquets'

  const visibleProducts = useMemo(() => {
    let list = activeCategory ? products.filter(product => product.categoryId === activeCategory.id) : products
    if (bouquetFilterOn && bouquetFilter) {
      list = list.filter(product => flowerStorefrontCategoryMatch(bouquetFilter, product.name, product.composition, product.price))
    }
    if (occasion) {
      list = list.filter(product => product.kind !== 'bouquet' || product.occasions.includes(occasion))
    }
    if (pricePreset !== 'all') {
      list = list.filter(product => flowerPricePresetMatch(product.price, pricePreset))
    }
    return list
  }, [products, activeCategory, bouquetFilterOn, bouquetFilter, occasion, pricePreset])

  const dayBouquetProducts = useMemo(
    () => visibleProducts.filter(product => product.dayBouquet),
    [visibleProducts],
  )
  const catalogProducts = useMemo(
    () => visibleProducts.filter(product => !product.dayBouquet),
    [visibleProducts],
  )

  const delivery = useMemo(() => normalizeFlowerDelivery(flower?.delivery), [flower?.delivery])
  const deadlineLine = useMemo(
    () => flowerStorefrontDeadlineLine(delivery, { today: FLOWER_TODAY_DAY }),
    [delivery],
  )
  const upsell = useMemo(() => products.filter(isUpsellProduct).slice(0, UPSELL_LIMIT), [products])
  const priceLabel = FLOWER_PRICE_PRESETS.find(item => item.id === pricePreset)?.label ?? 'Любая цена'

  useEffect(() => {
    if (!priceOpen) return
    const onDoc = (event: MouseEvent) => {
      if (priceBtn.current?.contains(event.target as Node)) return
      const menu = document.querySelector('[data-flower-price-menu]')
      if (menu?.contains(event.target as Node)) return
      setPriceOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPriceOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      window.removeEventListener('keydown', onKey)
    }
  }, [priceOpen])

  if (!flower) return null

  const detail = detailKey ? products.find(product => productKey(product) === detailKey) ?? null : null
  const positions = basket.items.reduce((sum, item) => sum + item.qty, 0)
  const total = flowerCartTotal(basket.items)
  const openCart = () => {
    if (desktop) setDrawerOpen(true)
    else onCheckout()
  }
  const goCheckout = () => {
    setDrawerOpen(false)
    onCheckout()
  }
  const lineQty = (product: StorefrontProduct) =>
    basket.items.find(item => flowerCartLineKey(item) === productKey(product))?.qty ?? 0

  const addLine = (product: StorefrontProduct, qty = 1) => {
    update(addFlowerBasketItem(
      basket.requestId ? basket : readFlowerBasket(app.id),
      {
        productId: product.id,
        kind: product.kind,
        name: product.name,
        price: product.price,
        compositionText: product.composition,
        qty,
      },
      maxQtyForAvailable(product.available),
    ))
  }

  const setQty = (product: StorefrontProduct, qty: number) => {
    if (qty < 1) {
      update(removeFlowerBasketItem(basket, product.id, product.kind))
      return
    }
    update(changeFlowerBasketQty(basket, product.id, qty, maxQtyForAvailable(product.available), product.kind))
  }

  const selectCategory = (id: string) => {
    setCategory(id)
    setBouquetFilter('')
  }

  const emptyText = activeId === 'all' ? 'Пока нет товаров на витрине.' : 'В этой категории ничего не нашли.'

  const discountBadge = (product: StorefrontProduct) => {
    if (product.basePrice == null || !(product.basePrice > product.price)) return 'только сегодня'
    const pct = Math.round((1 - product.price / product.basePrice) * 100)
    return `−${pct}% · только сегодня`
  }

  const renderDayBanner = (product: StorefrontProduct) => {
    const inBasket = lineQty(product)
    const max = maxQtyForAvailable(product.available)
    return (
      <article
        key={productKey(product)}
        className={ui.flowerStorefrontDayBanner}
        data-flower-day-bouquet
      >
        <button
          type="button"
          className={ui.flowerStorefrontDayBannerMedia}
          onClick={() => setDetailKey(productKey(product))}
          aria-label={product.name}
        >
          <FlowerProductThumb
            kind={product.kind}
            name={product.name}
            composition={product.composition}
            artKey={product.artKey}
          />
        </button>
        <div className={ui.flowerStorefrontDayBannerCopy}>
          <button
            type="button"
            className={ui.flowerStorefrontDayBannerTitle}
            onClick={() => setDetailKey(productKey(product))}
          >
            {product.name || 'Букет дня'}
          </button>
          {product.composition ? (
            <span className={ui.flowerStorefrontDayBannerComposition}>{product.composition}</span>
          ) : null}
          <span className={ui.flowerStorefrontDayBannerPrice}>
            {product.basePrice != null && product.basePrice > product.price ? (
              <>
                <s>{flowerMoney(product.basePrice)}</s>
                <strong>{flowerMoney(product.price)}</strong>
              </>
            ) : flowerMoney(product.price)}
          </span>
          <span className={ui.flowerStorefrontDayBadge}>{discountBadge(product)}</span>
          <div className={ui.flowerStorefrontDayBannerActions}>
            {inBasket > 0 ? (
              <FlowerCardStepper
                name={product.name}
                qty={inBasket}
                max={max}
                onChange={qty => setQty(product, qty)}
                onRemove={() => update(removeFlowerBasketItem(basket, product.id, product.kind))}
              />
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={event => {
                  event.stopPropagation()
                  addLine(product, 1)
                }}
              >
                В корзину
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }

  const renderCard = (product: StorefrontProduct) => {
    const inBasket = lineQty(product)
    const max = maxQtyForAvailable(product.available)
    const preorder = product.available <= 0
    return (
      <article
        key={productKey(product)}
        className={ui.flowerStorefrontCard}
      >
        <button
          type="button"
          className={ui.flowerStorefrontCardMedia}
          onClick={() => setDetailKey(productKey(product))}
          aria-label={product.name}
        >
          <FlowerProductThumb
            kind={product.kind}
            name={product.name}
            composition={product.composition}
            artKey={product.artKey}
          />
        </button>
        <div className={ui.flowerStorefrontCardCopy}>
          <button type="button" className={ui.flowerStorefrontCardTitle} onClick={() => setDetailKey(productKey(product))}>
            <strong>{product.name}</strong>
          </button>
          {product.composition ? <span className={ui.flowerStorefrontCardComposition}>{product.composition}</span> : null}
          {preorder ? <span className={ui.flowerStorefrontBadge}>Под заказ</span> : null}
          <span className={ui.flowerStorefrontCardPrice}>{flowerMoney(product.price)}</span>
          {inBasket > 0 ? (
            <FlowerCardStepper
              name={product.name}
              qty={inBasket}
              max={max}
              onChange={qty => setQty(product, qty)}
              onRemove={() => update(removeFlowerBasketItem(basket, product.id, product.kind))}
            />
          ) : (
            <button
              type="button"
              className={styles.secondary}
              onClick={event => {
                event.stopPropagation()
                addLine(product, 1)
              }}
            >
              В корзину
            </button>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className={ui.flowerStorefront} data-flower-storefront>
      <FlowerClientHeader app={app} onCart={openCart} onHome={onHome} />

      <header className={ui.flowerStorefrontHero}>
        <div className={ui.flowerStorefrontHeroCopy}>
          <p className={ui.flowerStorefrontBrand}>{flower.shopName || app.name || 'Цветочный магазин'}</p>
          {flower.shopTagline ? <p className={ui.flowerStorefrontTagline}>{flower.shopTagline}</p> : null}
          <p className={ui.flowerStorefrontDeliveryHint} data-flower-deadline>
            {deadlineLine}
          </p>
        </div>
      </header>

      <div className={ui.flowerStorefrontChips} role="tablist" aria-label="Категории">
        {[{ id: 'all', name: 'Все' }, ...visibleCategories].map(item => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={activeId === item.id}
            className={ui.flowerStorefrontChip}
            data-active={activeId === item.id || undefined}
            onClick={() => selectCategory(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className={ui.flowerStorefrontFilterRow} role="group" aria-label="Повод и цена">
        <div className={ui.flowerStorefrontChips} role="group" aria-label="Повод">
          {FLOWER_OCCASIONS.map(item => (
            <button
              key={item.id}
              type="button"
              aria-pressed={occasion === item.id}
              className={ui.flowerStorefrontChip}
              data-active={occasion === item.id || undefined}
              onClick={() => setOccasion(occasion === item.id ? '' : item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <button
          ref={priceBtn}
          type="button"
          className={`${ui.flowerStorefrontChip} ${ui.flowerStorefrontPriceChip}`}
          data-active={pricePreset !== 'all' || undefined}
          aria-haspopup="listbox"
          aria-expanded={priceOpen}
          data-flower-price-filter
          onClick={() => setPriceOpen(value => !value)}
        >
          {priceLabel}
          <ProtoIcon name="down" size={14} />
        </button>
      </div>

      {priceOpen && mounted ? createPortal(
        <div
          className={ui.flowerStorefrontPriceMenu}
          role="listbox"
          aria-label="Цена"
          data-flower-price-menu
          style={(() => {
            const rect = priceBtn.current?.getBoundingClientRect()
            if (!rect) return undefined
            return { top: rect.bottom + 6, left: Math.min(rect.left, window.innerWidth - 220) }
          })()}
        >
          {FLOWER_PRICE_PRESETS.map(item => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={pricePreset === item.id}
              data-active={pricePreset === item.id || undefined}
              onClick={() => { setPricePreset(item.id); setPriceOpen(false) }}
            >
              {item.label}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}

      {bouquetFilterOn ? (
        <div className={ui.flowerStorefrontChips} role="group" aria-label="Тип букета">
          {BOUQUET_FILTERS.map(item => (
            <button
              key={item.id}
              type="button"
              aria-pressed={bouquetFilter === item.id}
              className={ui.flowerStorefrontChip}
              data-active={bouquetFilter === item.id || undefined}
              onClick={() => setBouquetFilter(bouquetFilter === item.id ? '' : item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      {loading && !rows.length && !goodsRows?.length ? (
        <p className={ui.hint} role="status">Загружаем витрину…</p>
      ) : visibleProducts.length ? (
        <>
          {dayBouquetProducts.length ? (
            <div className={ui.flowerStorefrontDayRow} data-flower-day-bouquet-row>
              {dayBouquetProducts.map(product => renderDayBanner(product))}
            </div>
          ) : null}
          <div className={ui.flowerStorefrontGrid}>
            {catalogProducts.map(product => renderCard(product))}
          </div>
        </>
      ) : (
        <div className={ui.flowerStorefrontEmpty}>
          <p>{emptyText}</p>
          {activeId !== 'all' || occasion || pricePreset !== 'all' ? (
            <button
              type="button"
              className={styles.secondary}
              onClick={() => {
                selectCategory('all')
                setOccasion('')
                setPricePreset('all')
              }}
            >
              Сбросить фильтры
            </button>
          ) : null}
        </div>
      )}

      {positions > 0 ? (
        <div className={ui.flowerStorefrontStickyBar} data-flower-storefront-bar>
          <button type="button" className={styles.primary} onClick={openCart}>
            <span className={ui.flowerStorefrontStickyLabel}>
              {positions} {flowerCartPositionsWord(positions)} · {flowerMoney(total)} · Оформить
            </span>
          </button>
        </div>
      ) : null}

      {mounted && detail
        ? createPortal(
          <FlowerDetailModal
            product={detail}
            basket={basket}
            upsell={detail.kind === 'bouquet' ? upsell : []}
            onClose={() => setDetailKey(null)}
            onAdd={qty => addLine(detail, qty)}
            onChangeQty={qty => setQty(detail, qty)}
            onAddUpsell={item => addLine(item, 1)}
          />,
          document.body,
        )
        : null}

      {mounted && drawerOpen && desktop
        ? createPortal(
          <FlowerCartDrawer
            basket={basket}
            products={products}
            onClose={() => setDrawerOpen(false)}
            onCheckout={goCheckout}
            onChangeQty={(line, qty, max) => {
              if (qty < 1) update(removeFlowerBasketItem(basket, line.productId, line.kind))
              else update(changeFlowerBasketQty(basket, line.productId, qty, max, line.kind))
            }}
            onRemove={line => update(removeFlowerBasketItem(basket, line.productId, line.kind))}
          />,
          document.body,
        )
        : null}

    </div>
  )
}

function FlowerDetailModal({
  product,
  basket,
  upsell,
  onClose,
  onAdd,
  onChangeQty,
  onAddUpsell,
}: {
  product: StorefrontProduct
  basket: FlowerBasket
  upsell: readonly StorefrontProduct[]
  onClose: () => void
  onAdd: (qty: number) => void
  onChangeQty: (qty: number) => void
  onAddUpsell: (product: StorefrontProduct) => void
}) {
  const { name, composition, price, description } = product
  const max = maxQtyForAvailable(product.available)
  const inBasket = basket.items.find(item => flowerCartLineKey(item) === productKey(product))?.qty ?? 0
  const [qty, setQtyLocal] = useState(inBasket || 1)
  useEffect(() => {
    setQtyLocal(inBasket || 1)
  }, [inBasket, product.id, product.kind])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={ui.flowerStorefrontModalScrim} role="presentation" onClick={onClose}>
      <div
        className={ui.flowerStorefrontModal}
        role="dialog"
        aria-modal="true"
        aria-label={name}
        onClick={event => event.stopPropagation()}
      >
        <button type="button" className={ui.flowerStorefrontModalClose} aria-label="Закрыть" onClick={onClose}>
          <ProtoIcon name="close" size={18} />
        </button>
        <div className={ui.flowerStorefrontModalMedia}>
          <FlowerProductThumb
            kind={product.kind}
            name={name}
            composition={composition}
            artKey={product.artKey}
            size="detail"
          />
        </div>
        <div className={ui.flowerStorefrontModalCopy}>
          <h2 className={ui.flowerStorefrontCardTitle}><strong>{name}</strong></h2>
          {composition ? <p>{composition}</p> : null}
          {description ? <p>{description}</p> : null}
          <strong className={ui.flowerStorefrontCardPrice}>{flowerMoney(price)}</strong>
          {product.available <= 0 ? <span className={ui.flowerStorefrontBadge}>Под заказ</span> : null}
          <div className={ui.flowerStorefrontModalActions}>
            <div className={ui.flowerStorefrontCardStepper}>
              <ShopQtyStepper name={name} qty={qty} max={max} onChange={value => setQtyLocal(Math.max(1, Math.min(max, value)))} />
            </div>
            <button
              type="button"
              className={styles.primary}
              onClick={() => {
                if (inBasket > 0) onChangeQty(qty)
                else onAdd(qty)
                onClose()
              }}
            >
              В корзину · {flowerMoney(price * qty)}
            </button>
          </div>
        </div>
        {upsell.length ? (
          <section className={ui.flowerStorefrontUpsell} aria-label="Добавить к букету">
            <h3 className={ui.flowerStorefrontUpsellTitle}>Добавить к букету</h3>
            <ul className={ui.flowerStorefrontUpsellList}>
              {upsell.map(item => {
                const added = basket.items.find(line => flowerCartLineKey(line) === productKey(item))?.qty ?? 0
                return (
                  <li key={productKey(item)} className={ui.flowerStorefrontUpsellItem}>
                    <FlowerProductThumb kind={item.kind} name={item.name} artKey={item.artKey} size="line" />
                    <div className={ui.flowerStorefrontUpsellCopy}>
                      <strong>{item.name}</strong>
                      <span>{flowerMoney(item.price)}</span>
                    </div>
                    <button
                      type="button"
                      className={styles.secondary}
                      aria-label={`Добавить к букету: ${item.name}`}
                      onClick={() => onAddUpsell(item)}
                    >
                      {added > 0 ? `В корзине: ${added}` : 'Добавить'}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </div>
  )
}

function FlowerCartDrawer({
  basket,
  products,
  onClose,
  onCheckout,
  onChangeQty,
  onRemove,
}: {
  basket: FlowerBasket
  products: readonly StorefrontProduct[]
  onClose: () => void
  onCheckout: () => void
  onChangeQty: (line: FlowerCartLine, qty: number, max: number) => void
  onRemove: (line: FlowerCartLine) => void
}) {
  const total = flowerCartTotal(basket.items)
  const positions = basket.items.reduce((sum, item) => sum + item.qty, 0)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className={ui.flowerStorefrontDrawerScrim} role="presentation" onClick={onClose}>
      <aside
        className={ui.flowerStorefrontDrawer}
        role="dialog"
        aria-modal="true"
        aria-label="Корзина"
        onClick={event => event.stopPropagation()}
      >
        <header className={ui.flowerStorefrontDrawerHead}>
          <strong>Корзина</strong>
          <span>{positions} {flowerCartPositionsWord(positions)}</span>
          <button type="button" className={ui.flowerStorefrontModalClose} aria-label="Закрыть" onClick={onClose}>
            <ProtoIcon name="close" size={18} />
          </button>
        </header>
        <ul className={ui.flowerStorefrontDrawerList}>
          {basket.items.map(item => {
            const key = flowerCartLineKey(item)
            const product = products.find(entry => productKey(entry) === key)
            const max = product ? maxQtyForAvailable(product.available) : DEFAULT_MAX_QTY
            return (
              <li key={key} className={ui.flowerStorefrontDrawerLine}>
                <FlowerProductThumb
                  kind={item.kind}
                  name={item.name}
                  composition={item.compositionText}
                  artKey={product?.artKey}
                  size="line"
                />
                <div className={ui.flowerStorefrontDrawerCopy}>
                  <strong>{item.name}</strong>
                  {item.compositionText ? <small>{item.compositionText}</small> : null}
                  <div className={ui.flowerStorefrontDrawerQty}>
                    <ShopQtyStepper
                      name={item.name}
                      qty={item.qty}
                      max={max}
                      onChange={qty => onChangeQty(item, qty, max)}
                    />
                    <button
                      type="button"
                      className={ui.shopRemove}
                      aria-label={`Удалить: ${item.name}`}
                      onClick={() => onRemove(item)}
                    >
                      <ProtoIcon name="trash" size={18} />
                    </button>
                  </div>
                </div>
                <span className={ui.flowerStorefrontDrawerAmount}>{flowerMoney(item.price * item.qty)}</span>
              </li>
            )
          })}
        </ul>
        <footer className={ui.flowerStorefrontDrawerFooter}>
          <p className={ui.flowerStorefrontDrawerTotal}>
            <span>Итого</span>
            <strong>{flowerMoney(total)}</strong>
          </p>
          <button type="button" className={styles.primary} onClick={onCheckout}>
            Оформить
          </button>
        </footer>
      </aside>
    </div>
  )
}
