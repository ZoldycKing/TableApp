'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { purchaseMoney } from '@/lib/purchase-format'
import {
  flowerBouquetPricing,
  serializeFlowerBouquetLines,
  parseFlowerBouquetLines,
  type FlowerBouquetLine,
  type FlowerBouquetStockItem,
} from '@/lib/flower-bouquet-shared'
import {
  FLOWER_SALE_DEFAULT_NAME,
  flowerSaleStemPrice,
  flowerSalePositionsWord,
  flowerSalePaymentLabel,
} from '@/lib/flower-sale-shared'
import {
  flowerSaleBarcodeMatch,
  flowerSaleGoodsCategory,
  flowerSaleHallChips,
  flowerSaleMatchesQuery,
  flowerSaleTileInCategory,
  readFlowerSalePins,
  toggleFlowerSalePin,
  type FlowerSaleHallCategory,
  type FlowerSaleHallSort,
} from '@/lib/flower-sale-hall'
import { normalizeFlowerCatalogCategories } from '@/lib/flower-catalog-shared'
import { flowerSaleDotTint, type FlowerGlyphKind } from '@/lib/flower-glyph'
import { useVirtualRows } from '@/lib/use-virtual-rows'
import { Switch } from '@/components/ui'
import { useBuilderV2FormContext } from './form-preview'
import { usePublishedV2 } from './published-context'
import { builderV2StatusTone } from './record-presentation'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'

type Line = FlowerBouquetLine & { cost: number; stock: number }

type StockTile = {
  itemId: string
  name: string
  cost: number
  stock: number
  typeId: string
  kind: FlowerGlyphKind
  freshnessLabel: string
  barcode: string
  photoUrl: string
  sold7d: number
  catalogCategory: string
  artKey: string
}

type BouquetRow = {
  id: string
  name: string
  compositionRaw: unknown
  markup: number
  manualPrice: boolean
  price: number
}

type CategoryFilter = FlowerSaleHallCategory

type SoldSnapshot = {
  price: number
  paymentLabel: string
  clientText: string
  writeoffText: string
}

function itemsCollectionNode(context: NonNullable<ReturnType<typeof useBuilderV2FormContext>>, flower: NonNullable<NonNullable<ReturnType<typeof useBuilderV2FormContext>>['app']['flower']>) {
  return context.app.nodes.find(node => {
    if (node.type !== 'collection' || node.layout !== 'list') return false
    const source = context.app.sources.find(entry => entry.id === node.sourceId)
    return Boolean(source && source.tableId === flower.itemsTableId && !source.screenTableId)
  }) ?? context.app.nodes.find(node => {
    if (node.type !== 'collection') return false
    const source = context.app.sources.find(entry => entry.id === node.sourceId)
    return Boolean(source && source.tableId === flower.itemsTableId)
  })
}

function bouquetsCollectionNode(context: NonNullable<ReturnType<typeof useBuilderV2FormContext>>, flower: NonNullable<NonNullable<ReturnType<typeof useBuilderV2FormContext>>['app']['flower']>) {
  if (!flower.bouquetsTableId) return undefined
  return context.app.nodes.find(node => {
    if (node.type !== 'collection') return false
    const source = context.app.sources.find(entry => entry.id === node.sourceId)
    return Boolean(source && source.tableId === flower.bouquetsTableId)
  })
}

function movementsCollectionNode(context: NonNullable<ReturnType<typeof useBuilderV2FormContext>>, flower: NonNullable<NonNullable<ReturnType<typeof useBuilderV2FormContext>>['app']['flower']>) {
  const candidates = context.app.nodes.filter(node => {
    if (node.type !== 'collection') return false
    const source = context.app.sources.find(entry => entry.id === node.sourceId)
    return Boolean(source && source.tableId === flower.movementsTableId)
  })
  // Prefer the sale-movements source (not write-offs-only).
  const saleOnly = candidates.find(node => {
    if (!('sourceId' in node)) return false
    const source = context.app.sources.find(entry => entry.id === node.sourceId)
    if (!source?.filter || source.filter.op !== 'eq') return false
    const right = 'right' in source.filter ? source.filter.right : null
    return Boolean(right && right.kind === 'literal' && right.value === flower.typeSale)
  })
  return saleOnly ?? candidates[0]
}

async function readAllCollectionRows(
  published: NonNullable<ReturnType<typeof usePublishedV2>>,
  request: { nodeId: string; screenId: string },
) {
  const rows: import('@/lib/builder-v2-data-types').BuilderV2DataRecord[] = []
  let cursor: string | undefined
  for (let page = 0; page < 20; page += 1) {
    const result = await published.readData({ ...request, ...(cursor ? { cursor } : {}) })
    if (!result.ok) return result
    rows.push(...result.page.rows)
    if (!result.page.next) return { ok: true as const, rows }
    cursor = result.page.next
  }
  return { ok: true as const, rows }
}

const SALE_DAY = '2026-12-03'

function daysBetween(isoDay: string, today = SALE_DAY) {
  const a = Date.parse(`${isoDay}T12:00:00Z`)
  const b = Date.parse(`${today}T12:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999
  return Math.round((b - a) / 86_400_000)
}

function tileKind(typeId: string, flower: NonNullable<NonNullable<ReturnType<typeof useBuilderV2FormContext>>['app']['flower']>): FlowerGlyphKind {
  if (typeId === flower.typePack) return 'pack'
  if (typeId === flower.typeGreen) return 'green'
  if (typeId === flower.typeFlower) return 'flower'
  return 'unknown'
}

function writeoffLine(line: Line) {
  const n = line.qty
  const name = line.name || 'позиция'
  const lower = name.toLocaleLowerCase('ru-RU')
  if (/роз/.test(lower)) return `${n} ${n === 1 ? 'роза' : n < 5 ? 'розы' : 'роз'}`
  if (/тюльпан/.test(lower)) return `${n} ${n === 1 ? 'тюльпан' : n < 5 ? 'тюльпана' : 'тюльпанов'}`
  if (/хризантем/.test(lower)) return `${n} ${n === 1 ? 'хризантема' : n < 5 ? 'хризантемы' : 'хризантем'}`
  if (/эвкалипт/.test(lower)) return `${n} ${n === 1 ? 'эвкалипт' : n < 5 ? 'эвкалипта' : 'эвкалиптов'}`
  if (/лент/.test(lower)) return `${n} ${n === 1 ? 'лента' : n < 5 ? 'ленты' : 'лент'}`
  if (/крафт/.test(lower)) return `${n} ${n === 1 ? 'крафт' : 'крафт'}`
  return `${n}× ${name}`
}

/** Counter sale: search + compact stock list + bouquet panel. */
export function FlowerKassaEditor() {
  const context = useBuilderV2FormContext()
  const published = usePublishedV2()
  const flower = context?.app.flower
  const searchId = useId()
  const markupId = useId()
  const priceId = useId()
  const saveTechId = useId()
  const portalMarker = useRef<HTMLSpanElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRoot = useRef<HTMLDivElement>(null)
  const sortWrapRef = useRef<HTMLDivElement>(null)
  const hydrated = useRef(false)
  const submitSnapshotRef = useRef<SoldSnapshot | null>(null)
  const [frame, setFrame] = useState<HTMLElement | null>(null)
  const [mobile, setMobile] = useState(false)
  const [name, setName] = useState(FLOWER_SALE_DEFAULT_NAME)
  const [lines, setLines] = useState<Line[]>([])
  const [markup, setMarkup] = useState(String(flower?.defaultMarkupPercent ?? 100))
  const [manualPrice, setManualPrice] = useState(false)
  const [priceText, setPriceText] = useState('')
  const [payment, setPayment] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [sort, setSort] = useState<FlowerSaleHallSort>('frequent')
  const [sortOpen, setSortOpen] = useState(false)
  const [showOos, setShowOos] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const [pins, setPins] = useState<string[]>([])
  const [tiles, setTiles] = useState<StockTile[]>([])
  const [lookup, setLookup] = useState('')
  const [lookupReady, setLookupReady] = useState(false)
  const [techOpen, setTechOpen] = useState(false)
  const [techRows, setTechRows] = useState<BouquetRow[]>([])
  const [techLookup, setTechLookup] = useState('')
  const [techReady, setTechReady] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [saveTechOpen, setSaveTechOpen] = useState(false)
  const [saveTechName, setSaveTechName] = useState('')
  const [savedTechMsg, setSavedTechMsg] = useState('')
  const [sold, setSold] = useState<SoldSnapshot | null>(null)

  const compositionFieldId = flower?.saleCompositionFieldId
  const nameFieldId = flower?.saleNameFieldId
  const markupFieldId = flower?.saleMarkupFieldId
  const manualFieldId = flower?.saleManualPriceFieldId
  const priceFieldId = flower?.salePriceFieldId
  const paymentFieldId = flower?.salePaymentFieldId
  const dateFieldId = flower?.saleDateFieldId

  const sync = (next: {
    name?: string
    lines?: Line[]
    markup?: string
    manualPrice?: boolean
    priceText?: string
    payment?: string
  }) => {
    if (!context || !flower || !compositionFieldId || !nameFieldId || !markupFieldId || !manualFieldId || !priceFieldId || !paymentFieldId || !dateFieldId) return
    const nextName = next.name !== undefined ? next.name : name
    const nextLines = next.lines !== undefined ? next.lines : lines
    const nextMarkup = next.markup !== undefined ? next.markup : markup
    const nextManual = next.manualPrice !== undefined ? next.manualPrice : manualPrice
    const nextPriceText = next.priceText !== undefined ? next.priceText : priceText
    const nextPayment = next.payment !== undefined ? next.payment : payment
    if (next.name !== undefined) setName(next.name)
    if (next.lines !== undefined) setLines(next.lines)
    if (next.markup !== undefined) setMarkup(next.markup)
    if (next.manualPrice !== undefined) setManualPrice(next.manualPrice)
    if (next.priceText !== undefined) setPriceText(next.priceText)
    if (next.payment !== undefined) setPayment(next.payment)

    const markupNum = Number(String(nextMarkup).replace(',', '.').replace(/[^\d.]/g, ''))
    const priceNum = Number(String(nextPriceText).replace(',', '.').replace(/[^\d.]/g, ''))
    const stockById = new Map<string, FlowerBouquetStockItem>(nextLines.map(line => [line.itemId, {
      id: line.itemId,
      name: line.name || 'Позиция',
      cost: line.cost,
      stock: line.stock,
    }]))
    const priced = flowerBouquetPricing({
      lines: nextLines,
      stockById,
      markupPercent: Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100),
      manualPrice: nextManual,
      priceOverride: nextManual && Number.isFinite(priceNum) ? priceNum : null,
    })

    context.change(nameFieldId, nextName)
    context.change(compositionFieldId, serializeFlowerBouquetLines(nextLines))
    context.change(markupFieldId, Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100))
    context.change(manualFieldId, nextManual)
    context.change(priceFieldId, nextManual
      ? (Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : priced.price)
      : priced.price)
    context.change(paymentFieldId, (nextPayment || flower.paymentCash) ?? null)
    context.change(dateFieldId, SALE_DAY)
  }

  useEffect(() => {
    if (!context || !flower || hydrated.current) return
    hydrated.current = true
    const defaultMarkup = flower.defaultMarkupPercent ?? 100
    const defaultPayment = flower.paymentCash ?? ''
    setMarkup(String(defaultMarkup))
    setPayment(defaultPayment)
    sync({
      name: FLOWER_SALE_DEFAULT_NAME,
      lines: [],
      markup: String(defaultMarkup),
      manualPrice: false,
      priceText: '',
      payment: defaultPayment,
    })
  }, [Boolean(context), Boolean(flower)])

  useEffect(() => {
    setFrame(portalMarker.current?.closest('[data-navigation]') ?? portalMarker.current?.closest('[data-app-frame]') ?? null)
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const mq = window.matchMedia('(max-width: 767px)')
    const update = () => setMobile(mq.matches)
    update()
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (context?.success && submitSnapshotRef.current) {
      setSold(submitSnapshotRef.current)
      setSheetOpen(false)
    }
  }, [context?.success])

  useEffect(() => {
    if (!context?.app.id) return
    setPins(readFlowerSalePins(context.app.id))
  }, [context?.app.id])

  useEffect(() => {
    searchRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!published || !flower || !context) return
    const itemsNode = itemsCollectionNode(context, flower)
    if (!itemsNode) {
      setLookup('Список позиций недоступен')
      setTiles([])
      setLookupReady(true)
      return
    }
    setLookupReady(false)
    const movementsNode = movementsCollectionNode(context, flower)
    const saleScreenId = flower.kassaScreenId || flower.skladScreenId
    const load = async () => {
      try {
        const soldByItem = new Map<string, number>()
        if (movementsNode && flower.typeSale && flower.movementItemFieldId && flower.movementQtyFieldId && flower.movementDateFieldId && flower.movementKindFieldId) {
          const moves = await readAllCollectionRows(published, {
            nodeId: movementsNode.id,
            screenId: saleScreenId,
          })
          if (moves.ok) {
            for (const row of moves.rows) {
              if (String(row.values[flower.movementKindFieldId]) !== flower.typeSale) continue
              const day = String(row.values[flower.movementDateFieldId] || '').slice(0, 10)
              if (daysBetween(day) > 7) continue
              const itemId = String(row.values[flower.movementItemFieldId] || '')
              const qty = Math.abs(Number(row.values[flower.movementQtyFieldId]))
              if (!itemId || !Number.isFinite(qty)) continue
              soldByItem.set(itemId, (soldByItem.get(itemId) ?? 0) + qty)
            }
          }
        }
        const result = await readAllCollectionRows(published, { nodeId: itemsNode.id, screenId: flower.skladScreenId })
        if (!result.ok) {
          setLookup(result.error)
          setTiles([])
          setLookupReady(true)
          return
        }
        setLookup('')
        const barcodeField = flower.itemBarcodeFieldId
        const photoField = flower.itemPhotoFieldId
        const loaded = result.rows.map(row => {
          const cost = Number(row.values[flower.itemCostFieldId])
          const stock = Number(row.values[flower.itemStockFieldId])
          const typeId = String(row.values[flower.itemTypeFieldId] ?? '')
          const kind = tileKind(typeId, flower)
          const freshnessLabel = kind === 'pack'
            ? ''
            : String(row.display[flower.itemFreshnessFieldId] || '').trim()
          const barcode = barcodeField ? String(row.values[barcodeField] ?? row.display[barcodeField] ?? '').trim() : ''
          const photoRaw = photoField ? row.values[photoField] : null
          const photoUrl = typeof photoRaw === 'string' && /^https?:\/\//.test(photoRaw) ? photoRaw : ''
          const textField = (fieldId: string | undefined) => {
            if (!fieldId) return ''
            const shown = row.display[fieldId]
            if (shown && shown.trim()) return shown.trim()
            const raw = row.values[fieldId]
            return raw == null ? '' : String(raw).trim()
          }
          return {
            itemId: row.id,
            name: row.display[flower.itemNameFieldId] || 'Позиция',
            cost: Number.isFinite(cost) && cost >= 0 ? cost : 0,
            stock: Number.isFinite(stock) ? stock : 0,
            typeId,
            kind,
            freshnessLabel,
            barcode,
            photoUrl,
            sold7d: soldByItem.get(row.id) ?? 0,
            catalogCategory: textField(flower.itemCatalogCategoryFieldId),
            artKey: textField(flower.itemArtKeyFieldId),
          } satisfies StockTile
        })
        setTiles(loaded)
        setLookupReady(true)
      } catch {
        setLookup('Не удалось загрузить позиции')
        setTiles([])
        setLookupReady(true)
      }
    }
    void load()
  }, [published?.revision, published?.dataVersion, flower?.skladScreenId, Boolean(context)])

  useEffect(() => {
    if (!techOpen || !published || !flower || !context) return
    const bouquetsNode = bouquetsCollectionNode(context, flower)
    if (!bouquetsNode || !flower.bouquetsScreenId) {
      setTechLookup('Техкарты недоступны')
      setTechRows([])
      setTechReady(true)
      return
    }
    setTechReady(false)
    void published.readData({ nodeId: bouquetsNode.id, screenId: flower.bouquetsScreenId }).then(result => {
      if (!result.ok) {
        setTechLookup(result.error)
        setTechRows([])
        setTechReady(true)
        return
      }
      setTechLookup('')
      const rows = result.page.rows.map(row => ({
        id: row.id,
        name: flower.bouquetNameFieldId ? (row.display[flower.bouquetNameFieldId] || 'Техкарта') : 'Техкарта',
        compositionRaw: flower.bouquetCompositionFieldId ? row.values[flower.bouquetCompositionFieldId] : null,
        markup: flower.bouquetMarkupFieldId ? Number(row.values[flower.bouquetMarkupFieldId]) : (flower.defaultMarkupPercent ?? 100),
        manualPrice: flower.bouquetManualPriceFieldId
          ? row.values[flower.bouquetManualPriceFieldId] === true || row.values[flower.bouquetManualPriceFieldId] === 'true'
          : false,
        price: flower.bouquetPriceFieldId ? Number(row.values[flower.bouquetPriceFieldId]) : 0,
      }))
      setTechRows(rows)
      setTechReady(true)
    }).catch(() => {
      setTechLookup('Не удалось загрузить техкарты')
      setTechRows([])
      setTechReady(true)
    })
  }, [techOpen, published?.revision, published?.dataVersion, flower?.bouquetsScreenId, Boolean(context)])

  const catalogCategories = useMemo(
    () => normalizeFlowerCatalogCategories(flower?.catalogCategories),
    [flower?.catalogCategories],
  )
  const filteredTiles = useMemo(() => {
    let list = tiles.filter(tile => {
      if (!showOos && tile.stock <= 0) return false
      if (!flowerSaleTileInCategory(tile, category, catalogCategories)) return false
      return flowerSaleMatchesQuery(tile.name, tile.barcode, query)
    })
    list = [...list].sort((a, b) => {
      if (sort === 'alpha') return a.name.localeCompare(b.name, 'ru')
      if (sort === 'stock') return b.stock - a.stock || a.name.localeCompare(b.name, 'ru')
      return b.sold7d - a.sold7d || a.name.localeCompare(b.name, 'ru')
    })
    return list
  }, [tiles, showOos, category, catalogCategories, query, sort])
  const highlightIndex = Math.min(highlight, Math.max(0, filteredTiles.length - 1))
  const virtualKeys = useMemo(() => filteredTiles.map(tile => tile.itemId), [filteredTiles])
  const virtual = useVirtualRows(listRoot, virtualKeys, 44, [highlightIndex])

  useEffect(() => {
    if (!sortOpen) return
    const close = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Node)) return
      if (sortWrapRef.current && !sortWrapRef.current.contains(target)) setSortOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [sortOpen])

  useEffect(() => {
    const key = filteredTiles[highlightIndex]?.itemId
    if (!key || !listRoot.current) return
    const row = listRoot.current.querySelector(`[data-virtual-key="${CSS.escape(key)}"]`)
    row?.scrollIntoView({ block: 'nearest' })
  }, [highlightIndex, filteredTiles])

  if (!context || !flower || !compositionFieldId || !nameFieldId) return null

  const compositionInput = context.app.nodes.find(node =>
    node.type === 'input'
    && node.fieldId === compositionFieldId
    && context.app.nodes.some(form => form.id === context.scope.formId && form.type === 'form' && form.childIds.includes(node.id)),
  )
  const compositionError = compositionInput ? context.errors[compositionInput.id] : undefined

  const markupNum = Number(String(markup).replace(',', '.').replace(/[^\d.]/g, ''))
  const priceNum = Number(String(priceText).replace(',', '.').replace(/[^\d.]/g, ''))
  const stockById = new Map<string, FlowerBouquetStockItem>(lines.map(line => [line.itemId, {
    id: line.itemId,
    name: line.name || 'Позиция',
    cost: line.cost,
    stock: line.stock,
  }]))
  const priced = flowerBouquetPricing({
    lines,
    stockById,
    markupPercent: Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100),
    manualPrice,
    priceOverride: manualPrice && Number.isFinite(priceNum) ? priceNum : null,
  })

  const tileById = new Map(tiles.map(tile => [tile.itemId, tile]))
  const qtyByItem = new Map(lines.map(line => [line.itemId, line.qty]))
  const empty = lines.length === 0
  const pinnedTiles = pins.map(id => tileById.get(id)).filter((tile): tile is StockTile => Boolean(tile))
  const favoriteTiles = (pinnedTiles.length
    ? pinnedTiles
    : [...tiles].filter(tile => tile.stock > 0).sort((a, b) => b.sold7d - a.sold7d || a.name.localeCompare(b.name, 'ru'))
  ).slice(0, 12)
  const favoritesAreAuto = pinnedTiles.length === 0
  const sortLabel = sort === 'alpha' ? 'По алфавиту' : sort === 'stock' ? 'По остатку' : 'Часто продают'

  const paymentChoices = [
    { id: flower.paymentCash, label: 'Наличные' },
    { id: flower.paymentCard, label: 'Карта' },
    { id: flower.paymentTransfer, label: 'Перевод' },
  ].filter(choice => Boolean(choice.id)) as { id: string; label: string }[]

  const paymentLabel = flowerSalePaymentLabel(
    paymentChoices.find(choice => choice.id === payment)?.label
    || payment
    || 'Наличные',
  )

  const addTile = (tile: StockTile) => {
    const existing = lines.find(line => line.itemId === tile.itemId)
    if (existing) {
      if (existing.qty >= tile.stock) return
      setQty(tile.itemId, existing.qty + 1)
      return
    }
    sync({
      lines: [...lines, { itemId: tile.itemId, name: tile.name, qty: 1, cost: tile.cost, stock: tile.stock }],
    })
  }

  const setQty = (itemId: string, qty: number) => {
    const line = lines.find(item => item.itemId === itemId)
    const cap = line ? line.stock : tileById.get(itemId)?.stock ?? 1_000_000
    const next = Math.max(1, Math.min(cap, Math.trunc(qty) || 1))
    sync({ lines: lines.map(item => item.itemId === itemId ? { ...item, qty: next } : item) })
  }

  const clearSale = () => {
    const defaultMarkup = flower.defaultMarkupPercent ?? 100
    sync({
      name: FLOWER_SALE_DEFAULT_NAME,
      lines: [],
      markup: String(defaultMarkup),
      manualPrice: false,
      priceText: '',
    })
    setSavedTechMsg('')
  }

  const applyTechCard = (row: BouquetRow) => {
    const parsed = parseFlowerBouquetLines(row.compositionRaw)
    const enriched: Line[] = parsed.flatMap(line => {
      const fromTile = tiles.find(tile => tile.itemId === line.itemId)
      const stock = fromTile?.stock ?? 0
      const cost = fromTile?.cost ?? 0
      if (stock <= 0) return []
      return [{
        itemId: line.itemId,
        name: fromTile?.name || line.name || 'Позиция',
        qty: Math.min(line.qty, stock),
        cost,
        stock,
      }]
    })
    sync({
      name: row.name,
      lines: enriched,
      markup: String(Number.isFinite(row.markup) ? row.markup : (flower.defaultMarkupPercent ?? 100)),
      manualPrice: row.manualPrice,
      priceText: row.manualPrice && Number.isFinite(row.price) ? String(row.price) : '',
    })
    setTechOpen(false)
    if (mobile) setSheetOpen(true)
  }

  const confirmSaveTech = () => {
    const trimmed = saveTechName.trim()
    if (!trimmed) return
    sync({ name: trimmed })
    setSaveTechOpen(false)
    setSaveTechName('')
    const trigger = document.querySelector<HTMLButtonElement>('button[data-flower-kassa-save-tech]')
    if (trigger) {
      trigger.click()
      setSavedTechMsg('')
    } else {
      setSavedTechMsg('Название сохранено в форме. Добавьте кнопку сохранения техкарты в конструкторе.')
    }
  }

  const armSell = () => {
    submitSnapshotRef.current = {
      price: priced.price,
      paymentLabel,
      clientText: priced.clientCompositionText || priced.compositionText || 'Свой букет',
      writeoffText: lines.map(writeoffLine).join(', '),
    }
  }

  if (sold) {
    return <div className={ui.flowerKassaSuccess} data-flower-field="kassa">
      <div className={ui.flowerKassaSuccessCard}>
        <span className={ui.flowerKassaSuccessIcon} aria-hidden>
          <ProtoIcon name="check" size={28} />
        </span>
        <strong>Продажа оформлена · {purchaseMoney(sold.price)}</strong>
        <p className={ui.flowerKassaSuccessPayment}>{sold.paymentLabel}</p>
        <p className={ui.flowerKassaSuccessComposition}>{sold.clientText}</p>
        <p className={ui.flowerKassaSuccessWriteoff}>Со склада списано: {sold.writeoffText}</p>
        <div className={ui.flowerKassaSuccessActions}>
          <button
            type="button"
            className={styles.primary}
            onClick={() => { if (typeof window !== 'undefined') window.location.reload() }}
          >
            Новая продажа
          </button>
          {flower.salesScreenId ? <button
            type="button"
            className={styles.secondary}
            onClick={() => published?.navigate(flower.salesScreenId!)}
          >
            К продажам
          </button> : null}
        </div>
      </div>
    </div>
  }

  const lineRows = !empty ? <ul className={`${ui.purchaseEditorLines} ${ui.flowerKassaLines}`}>
    {lines.map(line => <li key={line.itemId} className={`${ui.purchaseEditorLine} ${ui.flowerBouquetLine}`}>
      <div className={ui.purchaseEditorCopy}>
        <strong>{line.name}</strong>
        <span className={ui.flowerWriteoffMeta}>{line.stock} шт · {purchaseMoney(line.cost)}/шт</span>
      </div>
      <div className={ui.flowerBouquetStepper} role="group" aria-label={`Количество: ${line.name}`}>
        <button type="button" className={ui.flowerBouquetStepperBtn} aria-label={`Уменьшить: ${line.name}`} disabled={line.qty <= 1} onClick={() => setQty(line.itemId, line.qty - 1)}>−</button>
        <input
          className={ui.flowerBouquetStepperInput}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={String(line.qty)}
          aria-label={`Количество: ${line.name}`}
          onChange={event => {
            const digits = event.target.value.replace(/\D/g, '')
            if (!digits) return
            setQty(line.itemId, Number(digits))
          }}
        />
        <button type="button" className={ui.flowerBouquetStepperBtn} aria-label={`Увеличить: ${line.name}`} disabled={line.qty >= line.stock} onClick={() => setQty(line.itemId, line.qty + 1)}>+</button>
      </div>
      <button
        type="button"
        className={ui.purchaseEditorRemove}
        aria-label={`Убрать ${line.name}`}
        onClick={() => sync({ lines: lines.filter(item => item.itemId !== line.itemId) })}
      >
        <ProtoIcon name="trash" size={18} />
      </button>
    </li>)}
  </ul> : null

  const ghostActions = !empty ? <div className={ui.flowerKassaBouquetGhostRow}>
    <button type="button" className={styles.secondary} onClick={() => { setSaveTechName(name); setSaveTechOpen(true) }}>
      Сохранить как техкарту
    </button>
    <button type="button" className={styles.secondary} disabled={context.disabled} onClick={clearSale}>Очистить</button>
  </div> : null

  const filledBody = !empty ? <>
    {lineRows}
    {compositionError ? <p role="alert" className={ui.dataError}>{compositionError}</p> : null}
    {priced.clientCompositionText ? <p className={ui.flowerBouquetClientPreview}>
      <span>Для клиента</span>
      <strong>{priced.clientCompositionText}</strong>
    </p> : null}
    <div className={ui.flowerBouquetSummary}>
      <div><span>Себестоимость</span><strong>{purchaseMoney(priced.cost)}</strong></div>
      <div><span>Наценка</span><strong>{priced.markupPercent} %</strong></div>
      <div><span>Цена</span><strong>{purchaseMoney(priced.price)}</strong></div>
      <div><span>Маржа</span><strong>{purchaseMoney(priced.margin)}</strong></div>
    </div>
    <div className={`${ui.flowerBouquetPricing} ${ui.flowerKassaPricingRow}`}>
      <label className={ui.flowerWriteoffBlock} htmlFor={markupId}>
        <span className={ui.flowerWriteoffLabel}>Наценка, %</span>
        <input
          id={markupId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={ui.flowerWriteoffQty}
          value={markup}
          disabled={manualPrice}
          onChange={event => sync({ markup: event.target.value.replace(/[^\d.,]/g, '') })}
        />
      </label>
      <div className={ui.flowerKassaPricingSwitch}>
        <Switch
          label="Ручная цена"
          checked={manualPrice}
          onChecked={next => {
            if (next) sync({ manualPrice: true, priceText: String(priced.price || '') })
            else sync({ manualPrice: false, priceText: '' })
          }}
        />
      </div>
      {manualPrice ? <label className={`${ui.flowerWriteoffBlock} ${ui.flowerKassaManualPrice}`} htmlFor={priceId}>
        <span className={ui.flowerWriteoffLabel}>Цена, ₽</span>
        <input
          id={priceId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className={ui.flowerWriteoffQty}
          value={priceText}
          onChange={event => sync({ priceText: event.target.value.replace(/[^\d.,]/g, '') })}
        />
      </label> : null}
    </div>
    {paymentChoices.length ? <div className={ui.flowerKassaChips} role="group" aria-label="Способ оплаты">
      {paymentChoices.map(choice => <button
        key={choice.id}
        type="button"
        className={ui.flowerKassaChip}
        data-active={payment === choice.id || undefined}
        aria-pressed={payment === choice.id}
        onClick={() => sync({ payment: choice.id })}
      >
        {choice.label}
      </button>)}
    </div> : null}
    {mobile ? ghostActions : null}
  </> : <div className={ui.flowerKassaEmptyState}>
    <span className={ui.flowerKassaEmptyIcon} aria-hidden>
      <ProtoIcon name="flower" size={28} />
    </span>
    <p>Найдите позицию слева или выберите из избранного</p>
    {mobile ? <button type="button" className={styles.secondary} onClick={() => setTechOpen(true)}>
      Начать с техкарты
    </button> : null}
  </div>

  const sellButton = <button
    type="submit"
    className={`${empty ? styles.secondary : styles.primary} ${ui.flowerKassaSellBtn}`}
    disabled={empty || context.disabled}
    onClick={armSell}
    data-muted={empty || undefined}
  >
    {empty ? 'Продать' : `Продать · ${purchaseMoney(priced.price)}`}
  </button>

  const panelFooter = <div className={ui.flowerKassaBouquetFooter}>
    {sellButton}
    {!mobile ? ghostActions : null}
    {savedTechMsg ? <p className={ui.hint} role="status">{savedTechMsg}</p> : null}
  </div>

  const panelHeader = <div className={ui.flowerKassaBouquetHead}>
    <div className={ui.flowerKassaBouquetTitle}>
      <strong>Букет</strong>
      {!empty ? <span>{lines.length} {flowerSalePositionsWord(lines.length)}</span> : null}
    </div>
    <button type="button" className={styles.secondary} onClick={() => setTechOpen(open => !open)}>
      Начать с техкарты
    </button>
  </div>

  const bouquetPanel = <div className={ui.flowerKassaBouquetInner} data-empty={empty || undefined}>
    {panelHeader}
    <div className={ui.flowerKassaBouquetScroll}>
      {filledBody}
    </div>
    {panelFooter}
  </div>

  const techPopover = techOpen && typeof document !== 'undefined' ? createPortal(
    <div className={ui.flowerKassaTechPopover} role="dialog" aria-modal="true" aria-label="Техкарты">
      <button type="button" className={ui.flowerKassaSheetScrim} aria-label="Закрыть" onClick={() => setTechOpen(false)} />
      <div className={ui.flowerKassaTechPanel}>
        <div className={ui.flowerKassaTechHead}>
          <h3>Техкарты</h3>
          <button type="button" className={styles.textButton} onClick={() => setTechOpen(false)}>Закрыть</button>
        </div>
        {techRows.length ? <ul className={ui.purchasePicks}>
          {techRows.map(row => <li key={row.id}>
            <button type="button" className={ui.purchasePick} onClick={() => applyTechCard(row)}>
              <span className={ui.purchasePickCopy}>
                <strong>{row.name}</strong>
                <small>{Number.isFinite(row.price) && row.price > 0 ? purchaseMoney(row.price) : 'Без цены'}</small>
              </span>
              <span className={ui.purchasePickAction}>Выбрать</span>
            </button>
          </li>)}
        </ul> : <p className={ui.hint}>
          {techLookup || (!techReady ? 'Загружаем техкарты…' : 'Техкарты не найдены.')}
        </p>}
      </div>
    </div>,
    frame ?? document.body,
  ) : null

  const saveTechModal = saveTechOpen && typeof document !== 'undefined' ? createPortal(
    <div className={ui.flowerKassaTechPopover} role="dialog" aria-modal="true" aria-labelledby={saveTechId}>
      <button type="button" className={ui.flowerKassaSheetScrim} aria-label="Закрыть" onClick={() => setSaveTechOpen(false)} />
      <div className={ui.flowerKassaTechPanel} data-compact>
        <h3 id={saveTechId}>Сохранить как техкарту</h3>
        <label className={ui.flowerWriteoffBlock}>
          <span className={ui.flowerWriteoffLabel}>Название</span>
          <input
            type="text"
            className={ui.flowerWriteoffNote}
            value={saveTechName}
            maxLength={200}
            autoFocus
            onChange={event => setSaveTechName(event.target.value)}
          />
        </label>
        <div className={ui.flowerKassaBouquetActions}>
          <button type="button" className={styles.primary} disabled={!saveTechName.trim()} onClick={confirmSaveTech}>Сохранить</button>
          <button type="button" className={styles.secondary} onClick={() => setSaveTechOpen(false)}>Отмена</button>
        </div>
      </div>
    </div>,
    frame ?? document.body,
  ) : null

  const mobileSheet = mobile && sheetOpen && typeof document !== 'undefined' ? createPortal(
    <div className={ui.flowerKassaSheetScrim} onClick={() => setSheetOpen(false)}>
      <div
        className={ui.flowerKassaSheet}
        role="dialog"
        aria-modal="true"
        aria-label="Букет"
        onClick={event => event.stopPropagation()}
      >
        <div className={ui.flowerKassaSheetHead}>
          <strong>Букет</strong>
          <button type="button" className={ui.flowerKassaSheetClose} aria-label="Закрыть" onClick={() => setSheetOpen(false)}>
            <ProtoIcon name="close" size={20} />
          </button>
        </div>
        <div className={ui.flowerKassaSheetBody}>
          {filledBody}
        </div>
        <div className={ui.flowerKassaSheetFooter}>
          {panelFooter}
        </div>
      </div>
    </div>,
    frame ?? document.body,
  ) : null

  const categoryChips = flowerSaleHallChips(tiles, catalogCategories, { showOutOfStock: showOos })
  const activeCategory = categoryChips.some(chip => chip.id === category) ? category : 'all'
  if (activeCategory !== category) setCategory('all')

  const commitSearch = () => {
    const barcodeHit = flowerSaleBarcodeMatch(tiles, query)
    if (barcodeHit && barcodeHit.stock > 0) {
      addTile(barcodeHit)
      setQuery('')
      setHighlight(0)
      return
    }
    const tile = filteredTiles[highlightIndex]
    if (tile && tile.stock > 0) addTile(tile)
  }

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlight(index => Math.min(filteredTiles.length - 1, index + 1))
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlight(index => Math.max(0, index - 1))
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      commitSearch()
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      setQuery('')
      setHighlight(0)
    }
  }

  const renderStockRow = (tile: StockTile, index: number, opts?: { favorite?: boolean }) => {
    const dotTint = flowerSaleDotTint(tile.name, tile.kind)
    const stem = flowerSaleStemPrice(tile.cost, Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100))
    const selectedQty = qtyByItem.get(tile.itemId) ?? 0
    const pinned = pins.includes(tile.itemId)
    const oos = tile.stock <= 0
    const goodsLabel = flowerSaleGoodsCategory(tile, catalogCategories)?.name ?? ''
    return <div
      key={tile.itemId}
      className={ui.flowerSaleRow}
      data-virtual-key={opts?.favorite ? undefined : tile.itemId}
      data-highlight={!opts?.favorite && index === highlightIndex || undefined}
      data-oos={oos || undefined}
      ref={opts?.favorite ? undefined : virtual.measure}
    >
      <button
        type="button"
        className={ui.flowerSaleRowMain}
        disabled={oos}
        aria-label={oos ? `${tile.name}, нет в наличии` : `Добавить: ${tile.name}`}
        onClick={() => { if (!oos) addTile(tile) }}
      >
        {tile.photoUrl
          ? <img className={ui.flowerSaleRowPhoto} src={tile.photoUrl} alt="" width={28} height={28} />
          : <span className={ui.flowerSaleRowDot} data-tint={dotTint} aria-hidden />}
        <span className={ui.flowerSaleRowCopy}>
          <strong>{tile.name}</strong>
          <span className={ui.flowerSaleRowMeta}>
            {tile.freshnessLabel
              ? <span className={ui.statusBadge} data-tone={builderV2StatusTone(tile.freshnessLabel)}>{tile.freshnessLabel}</span>
              : null}
            {goodsLabel ? <span>{goodsLabel}</span> : null}
            <span>{tile.stock} шт</span>
            <span>{purchaseMoney(stem)}/шт</span>
          </span>
        </span>
        {selectedQty > 0 ? <span className={ui.flowerSaleRowQty} aria-hidden>×{selectedQty}</span> : null}
      </button>
      <button
        type="button"
        className={ui.flowerSaleRowPin}
        aria-label={pinned ? `Убрать из избранного: ${tile.name}` : `В избранное: ${tile.name}`}
        aria-pressed={pinned}
        onClick={() => setPins(toggleFlowerSalePin(context.app.id, tile.itemId))}
      >
        <ProtoIcon name={pinned ? 'pinFilled' : 'pin'} size={16} />
      </button>
      <button
        type="button"
        className={ui.flowerSaleRowAdd}
        disabled={oos}
        aria-label={`Добавить: ${tile.name}`}
        onClick={() => { if (!oos) addTile(tile) }}
      >
        <ProtoIcon name="plus" size={18} />
      </button>
    </div>
  }

  return <>
    <span ref={portalMarker} hidden />
    <div className={ui.flowerKassaEditor} data-flower-field="kassa" data-flower-sale-hall="">
      <div className={ui.flowerKassaLayout}>
        <section className={ui.flowerKassaStock} aria-label="Позиции склада">
          <label className={ui.flowerSaleSearch} htmlFor={searchId}>
            <ProtoIcon name="search" size={18} />
            <span className="sr-only">Поиск</span>
            <input
              ref={searchRef}
              id={searchId}
              type="text"
              inputMode="search"
              enterKeyHint="search"
              placeholder="Название или штрихкод"
              value={query}
              maxLength={200}
              autoComplete="off"
              autoFocus
              onChange={event => { setQuery(event.target.value); setHighlight(0) }}
              onKeyDown={onSearchKeyDown}
            />
          </label>

          {favoriteTiles.length ? <div className={ui.flowerSaleFavorites} aria-label={favoritesAreAuto ? 'Часто продают' : 'Избранное'}>
            <div className={ui.flowerSaleFavoritesHead}>
              <strong>{favoritesAreAuto ? 'Часто продают' : 'Избранное'}</strong>
            </div>
            <div className={ui.flowerSaleFavoritesScroll}>
              {favoriteTiles.map(tile => {
                const dotTint = flowerSaleDotTint(tile.name, tile.kind)
                const selectedQty = qtyByItem.get(tile.itemId) ?? 0
                return <button
                  key={tile.itemId}
                  type="button"
                  className={ui.flowerSaleFavoriteChip}
                  disabled={tile.stock <= 0}
                  onClick={() => { if (tile.stock > 0) addTile(tile) }}
                >
                  {tile.photoUrl
                    ? <img src={tile.photoUrl} alt="" width={20} height={20} />
                    : <span className={ui.flowerSaleRowDot} data-tint={dotTint} aria-hidden />}
                  <span className={ui.flowerSaleFavoriteName}>{tile.name}</span>
                  <small>{tile.stock} шт</small>
                  {selectedQty > 0 ? <em>×{selectedQty}</em> : null}
                </button>
              })}
            </div>
          </div> : null}

          <div className={ui.flowerSaleToolbar}>
            <div className={`${ui.flowerKassaChips} ${ui.flowerKassaChipScroll}`} role="group" aria-label="Категория">
              {categoryChips.map(chip => <button
                key={chip.id}
                type="button"
                className={ui.flowerKassaChip}
                data-active={category === chip.id || undefined}
                aria-pressed={category === chip.id}
                onClick={() => { setCategory(chip.id); setHighlight(0) }}
              >
                {chip.label} · {chip.count}
              </button>)}
            </div>
            <div className={ui.flowerSaleSortWrap} ref={sortWrapRef}>
              <button
                type="button"
                className={ui.flowerSaleSortButton}
                aria-haspopup="listbox"
                aria-expanded={sortOpen}
                onClick={() => setSortOpen(open => !open)}
              >
                <ProtoIcon name="sort" size={16} />
                <span>{sortLabel}</span>
              </button>
              {sortOpen ? <div className={ui.flowerSaleSortMenu} role="listbox" aria-label="Сортировка">
                {([
                  ['frequent', 'Часто продают'],
                  ['alpha', 'По алфавиту'],
                  ['stock', 'По остатку'],
                ] as const).map(([id, label]) => <button
                  key={id}
                  type="button"
                  role="option"
                  aria-selected={sort === id}
                  data-active={sort === id || undefined}
                  onClick={() => { setSort(id); setSortOpen(false); setHighlight(0) }}
                >{label}</button>)}
              </div> : null}
            </div>
          </div>

          <div className={ui.flowerSaleOosToggle}>
            <Switch
              label="Показать закончившиеся"
              checked={showOos}
              onChecked={next => { setShowOos(next); setHighlight(0) }}
            />
          </div>

          {filteredTiles.length ? <div
            ref={listRoot}
            className={ui.flowerSaleList}
            onScroll={virtual.onScroll}
            role="listbox"
            aria-label="Склад"
          >
            {virtual.items.map((item, i) => {
              const tile = filteredTiles[item.index]
              if (!tile) return null
              const previous = virtual.items[i - 1]
              const gap = previous ? item.start - (previous.start + previous.size) : item.start
              return <div key={tile.itemId}>
                {gap > 0 ? <div aria-hidden style={{ height: gap }} /> : null}
                {renderStockRow(tile, item.index)}
              </div>
            })}
            {virtual.items.length && virtual.total > virtual.items.at(-1)!.start + virtual.items.at(-1)!.size ? (
              <div aria-hidden style={{ height: virtual.total - virtual.items.at(-1)!.start - virtual.items.at(-1)!.size }} />
            ) : null}
          </div> : <div className={ui.flowerSaleEmpty}>
            <p>{lookup || (!lookupReady ? 'Загружаем склад…' : query.trim() ? 'Ничего не нашли' : published ? 'Нет позиций в наличии.' : 'Склад откроется в опубликованном приложении.')}</p>
            {query.trim() && flower.priemkaScreenId ? <button
              type="button"
              className={styles.secondary}
              onClick={() => published?.navigate(flower.priemkaScreenId)}
            >
              Принять товар
            </button> : null}
          </div>}
        </section>

        {!mobile ? <aside className={ui.flowerKassaBouquet} aria-label="Текущий букет">
          {bouquetPanel}
        </aside> : null}
      </div>

      {mobile ? <div className={ui.flowerKassaMobileBar} data-empty={empty || undefined}>
        <button
          type="button"
          className={ui.flowerKassaMobileBarMain}
          aria-expanded={sheetOpen}
          onClick={() => setSheetOpen(true)}
        >
          <span>
            {empty
              ? 'Букет пуст'
              : `${lines.length} ${flowerSalePositionsWord(lines.length)} · ${purchaseMoney(priced.price)}`}
          </span>
          <ProtoIcon name="up" size={18} />
        </button>
        <button
          type="submit"
          className={`${empty ? styles.secondary : styles.primary} ${ui.flowerKassaMobileBarSell}`}
          disabled={empty || context.disabled}
          onClick={armSell}
          data-muted={empty || undefined}
        >
          Продать
        </button>
      </div> : null}
    </div>
    {techPopover}
    {saveTechModal}
    {mobileSheet}
  </>
}
