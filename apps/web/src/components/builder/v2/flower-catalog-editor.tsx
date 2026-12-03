'use client'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppV2, AppV2Node } from '@tableapp/schema/app-v2'
import { purchaseMoney } from '@/lib/purchase-format'
import {
  FLOWER_CATALOG_ART_LABELS,
  flowerCatalogArtForCategoryName,
  flowerCatalogArtKeys,
  flowerCatalogGuessArt,
  flowerCatalogResolveCategory,
  flowerCatalogStockKind,
  normalizeFlowerCatalogCategories,
  type FlowerCatalogStockKind,
} from '@/lib/flower-catalog-shared'
import { flowerGlyphForItem, type FlowerGlyph } from '@/lib/flower-glyph'
import { flowerSaleNormalizeQuery } from '@/lib/flower-sale-hall'
import { useVirtualRows } from '@/lib/use-virtual-rows'
import { Select, Switch, ruCount } from '@/components/ui'
import type { BuilderV2DataRecord } from '@/lib/builder-v2-data-types'
import { useBuilderV2FormContext } from './form-preview'
import { usePublishedV2 } from './published-context'
import { FlowerGoodsArt } from './flower-goods-art'
import { ListScreenShell, ShellSearchField } from './layout-shell'
import { BuilderV2MoneyInput } from './money-input'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import scroll from './scroll-overflow.module.css'
import { useScrollOverflow } from './scroll-overflow'
import ui from './view.module.css'

type FlowerConfig = NonNullable<AppV2['flower']>

const ALL = 'all'
const NONE = 'none'
const STEM_ART = new Set(['rose', 'tulip', 'chrys', 'mix'])

type ProductRow = {
  id: string
  name: string
  categoryId: string
  categoryName: string
  categoryHidden: boolean
  artKey: string
  stockKind: FlowerCatalogStockKind
  price: number
  cost: number
  stock: number
  visible: boolean
}

function cellText(row: BuilderV2DataRecord, fieldId: string | undefined) {
  if (!fieldId) return ''
  const shown = row.display[fieldId]
  if (shown && shown.trim()) return shown.trim()
  const raw = row.values[fieldId]
  return raw == null ? '' : String(raw).trim()
}

function cellNumber(row: BuilderV2DataRecord, fieldId: string | undefined) {
  if (!fieldId) return 0
  const value = Number(row.values[fieldId])
  return Number.isFinite(value) ? value : 0
}

function productRows(rows: readonly BuilderV2DataRecord[], flower: FlowerConfig, categories: ReturnType<typeof normalizeFlowerCatalogCategories>): ProductRow[] {
  return rows.map(row => {
    const artKey = cellText(row, flower.itemArtKeyFieldId)
    const typeId = flower.itemTypeFieldId ? String(row.values[flower.itemTypeFieldId] ?? '') : ''
    const stockKind = flowerCatalogStockKind(typeId, { flower: flower.typeFlower, green: flower.typeGreen, pack: flower.typePack })
    const category = flowerCatalogResolveCategory({ categoryName: cellText(row, flower.itemCatalogCategoryFieldId), artKey, stockKind }, categories)
    const price = cellNumber(row, flower.itemRetailPriceFieldId)
    const visibleRaw = flower.itemStorefrontVisibleFieldId ? row.values[flower.itemStorefrontVisibleFieldId] : undefined
    return {
      id: row.id,
      name: cellText(row, flower.itemNameFieldId) || 'Товар',
      categoryId: category?.id ?? NONE,
      categoryName: category?.name ?? '',
      categoryHidden: Boolean(category?.hidden),
      artKey,
      stockKind,
      price,
      cost: cellNumber(row, flower.itemCostFieldId),
      stock: Math.max(0, Math.trunc(cellNumber(row, flower.itemStockFieldId))),
      visible: visibleRaw !== false && price > 0 && !category?.hidden,
    }
  })
}

function visibilityLabel(product: ProductRow) {
  if (product.visible) return 'На витрине'
  if (product.price <= 0) return 'Нет цены'
  return 'Скрыт'
}

async function readAllRows(
  published: NonNullable<ReturnType<typeof usePublishedV2>>,
  request: { nodeId: string; screenId: string },
) {
  const rows: BuilderV2DataRecord[] = []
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

/** 32px avatar: tinted glyph for stems/greens/packaging (as on Склад), flat illustration for goods. */
function ProductThumb({ artKey, name, stockKind = 'unknown' }: { artKey: string; name: string; stockKind?: FlowerCatalogStockKind }) {
  const guess = !artKey && stockKind === 'unknown' ? flowerCatalogGuessArt(name, 'gift') : ''
  const art = artKey && !STEM_ART.has(artKey) ? artKey : STEM_ART.has(guess) ? '' : guess
  if (art) {
    return <span className={`${ui.flowerBouquetThumb} ${ui.flowerCatalogThumb}`} data-goods aria-hidden>
      <FlowerGoodsArt artKey={art} title={name} />
    </span>
  }
  const glyph: FlowerGlyph = flowerGlyphForItem(name, stockKind)
  return <span className={`${ui.flowerBouquetThumb} ${ui.flowerCatalogThumb}`} data-flower={glyph.key} aria-hidden>
    <ProtoIcon name={glyph.icon} size={18} />
  </span>
}

/** Owner «Товары»: product list + category strip. Edit opens the product screen; add opens the create form. */
export function FlowerCatalogEditor({ app, screenId, nodeId, addAction }: {
  app: AppV2
  screenId: string
  nodeId: string
  addAction?: ReactNode
}) {
  const published = usePublishedV2()
  const flower = app.flower
  const listRoot = useRef<HTMLDivElement>(null)
  const chipsRoot = useRef<HTMLDivElement>(null)
  const [rows, setRows] = useState<BuilderV2DataRecord[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<string>(ALL)

  const categories = useMemo(() => normalizeFlowerCatalogCategories(flower?.catalogCategories), [flower?.catalogCategories])

  useEffect(() => {
    if (!published) return
    let cancelled = false
    setReady(false)
    void readAllRows(published, { nodeId, screenId }).then(result => {
      if (cancelled) return
      if (!result.ok) {
        setError(result.error)
        setRows([])
      } else {
        setError('')
        setRows(result.rows)
      }
      setReady(true)
    }).catch(() => {
      if (cancelled) return
      setError('Не удалось загрузить товары')
      setRows([])
      setReady(true)
    })
    return () => { cancelled = true }
  }, [published?.revision, published?.dataVersion, nodeId, screenId])

  const products = useMemo(() => (flower ? productRows(rows, flower, categories) : []), [rows, flower, categories])
  const strip = useMemo(() => {
    const counts = new Map<string, number>()
    for (const product of products) counts.set(product.categoryId, (counts.get(product.categoryId) ?? 0) + 1)
    const chips = [{ id: ALL, label: 'Все', count: products.length }]
    for (const item of categories) {
      if (item.kind === 'bouquets') continue
      const count = counts.get(item.id) ?? 0
      if (count > 0) chips.push({ id: item.id, label: item.name, count })
    }
    const loose = counts.get(NONE) ?? 0
    if (loose > 0) chips.push({ id: NONE, label: 'Без категории', count: loose })
    return chips
  }, [products, categories])
  const activeCategory = strip.some(chip => chip.id === category) ? category : ALL
  useScrollOverflow(chipsRoot, [strip])

  const filtered = useMemo(() => {
    const q = flowerSaleNormalizeQuery(query)
    return products.filter(product => {
      if (activeCategory !== ALL && product.categoryId !== activeCategory) return false
      return !q || flowerSaleNormalizeQuery(`${product.name} ${product.categoryName}`).includes(q)
    })
  }, [products, activeCategory, query])
  const keys = useMemo(() => filtered.map(product => product.id), [filtered])
  const virtual = useVirtualRows(listRoot, keys, 56)

  if (!flower) return null
  const openProduct = (id: string) => {
    if (published && flower.catalogProductScreenId) published.navigate(flower.catalogProductScreenId, id)
  }
  const visibleCount = products.filter(product => product.visible).length
  const meta = ready && !error
    ? `${ruCount(products.length, 'товар', 'товара', 'товаров')} · на витрине ${visibleCount}`
    : undefined
  const emptyText = error
    || (!ready ? 'Загружаем товары…' : !published ? 'Товары откроются в опубликованном приложении.' : query.trim() || activeCategory !== ALL ? 'Ничего не нашли' : 'Товаров пока нет. Добавьте первый или оформите приёмку.')

  const renderRow = (product: ProductRow) => <button
    key={product.id}
    type="button"
    className={ui.flowerCatalogRow}
    data-virtual-key={product.id}
    ref={virtual.measure as (node: HTMLButtonElement | null) => void}
    aria-label={`Изменить: ${product.name}`}
    onClick={() => openProduct(product.id)}
  >
    <ProductThumb artKey={product.artKey} name={product.name} stockKind={product.stockKind} />
    <span className={ui.flowerCatalogRowCopy}>
      <strong>{product.name}</strong>
      <span className={ui.flowerCatalogRowMeta}>
        <span>{product.categoryName || 'Без категории'}</span>
        <span>{product.stock} шт</span>
      </span>
    </span>
    <span className={ui.flowerCatalogCol} data-col="category" data-empty={!product.categoryName || undefined}>{product.categoryName || 'Без категории'}</span>
    <span className={ui.flowerCatalogCol} data-col="stock"><strong>{product.stock}</strong></span>
    <span className={ui.flowerCatalogCol} data-col="cost">{product.cost > 0 ? purchaseMoney(product.cost) : '—'}</span>
    <span className={ui.flowerCatalogRowPrice}>
      <span className={ui.flowerCatalogCol} data-col="price"><strong>{product.price > 0 ? purchaseMoney(product.price) : '—'}</strong></span>
      <span className={ui.flowerCatalogCol} data-col="visible">
        <span className={ui.statusBadge} data-tone={product.visible ? 'mint' : product.price > 0 ? undefined : 'amber'}>{visibilityLabel(product)}</span>
      </span>
    </span>
    <span className={ui.flowerCatalogEdit} aria-hidden>
      <ProtoIcon name="edit" size={18} />
    </span>
  </button>

  const filterBar = <div className={ui.flowerCatalogFilters}>
    <ShellSearchField value={query} onChange={setQuery} placeholder="Название или категория" label="Поиск товара" />
    <div className={ui.flowerCatalogChipsWrap}>
      <div
        ref={chipsRoot}
        className={`${ui.flowerKassaChips} ${ui.flowerKassaChipScroll} ${scroll.row}`}
        role="group"
        aria-label="Категории товаров"
      >
        {strip.map(chip => <button
          key={chip.id}
          type="button"
          className={ui.flowerKassaChip}
          data-active={activeCategory === chip.id || undefined}
          aria-pressed={activeCategory === chip.id}
          onClick={() => setCategory(chip.id)}
        >
          {chip.label} · {chip.count}
        </button>)}
      </div>
    </div>
  </div>

  return <div className={ui.flowerCatalog} data-flower-catalog>
    <ListScreenShell
      title="Товары"
      meta={meta}
      actions={addAction ? <div className={ui.purchaseToolbarEnd}>{addAction}</div> : undefined}
      filterBar={filterBar}
      footer={<span>Остаток считают «Приёмка» и «Списания». Здесь меняются название, категория, иллюстрация, цена и описание.</span>}
    >
      {filtered.length ? <>
        <div className={ui.flowerCatalogListHeader} aria-hidden="true">
          <span />
          <span>Товар</span>
          <span>Категория</span>
          <span className={ui.stockListMoney}>Остаток</span>
          <span className={ui.stockListMoney}>Себестоимость</span>
          <span className={ui.stockListMoney}>Цена</span>
          <span>Витрина</span>
          <span />
        </div>
        <div ref={listRoot} className={ui.flowerCatalogList} data-scroll={keys.length > 60 || undefined} onScroll={virtual.onScroll} role="list" aria-label="Товары">
          {virtual.items.map((item, i) => {
            const product = filtered[item.index]
            if (!product) return null
            const previous = virtual.items[i - 1]
            const gap = previous ? item.start - (previous.start + previous.size) : item.start
            return <div key={product.id} role="listitem">
              {gap > 0 ? <div aria-hidden style={{ height: gap }} /> : null}
              {renderRow(product)}
            </div>
          })}
          {virtual.items.length && virtual.total > virtual.items.at(-1)!.start + virtual.items.at(-1)!.size ? (
            <div aria-hidden style={{ height: virtual.total - virtual.items.at(-1)!.start - virtual.items.at(-1)!.size }} />
          ) : null}
        </div>
      </> : <div className={ui.flowerCatalogEmpty}>
        <p>{emptyText}</p>
        {ready && !error && !products.length && flower.priemkaScreenId ? <button
          type="button"
          className={styles.secondary}
          onClick={() => published?.navigate(flower.priemkaScreenId)}
        >
          Оформить приёмку
        </button> : null}
      </div>}
    </ListScreenShell>
  </div>
}

/** Product fields for the «Товары» create/edit forms (replaces generic inputs on the first field). */
export function FlowerCatalogProductEditor() {
  const context = useBuilderV2FormContext()
  const published = usePublishedV2()
  const flower = context?.app.flower
  const nameId = useId()
  const descriptionId = useId()
  const barcodeId = useId()
  const [stock, setStock] = useState<number | null>(null)

  const recordId = context?.scope.recordId
  const screenId = context?.scope.screenId
  useEffect(() => {
    if (!published || !flower || !recordId || !screenId) return
    let cancelled = false
    void published.readRecord({ screenId, recordId }).then(result => {
      if (cancelled || !result.ok) return
      const value = Number(result.record.values[flower.itemStockFieldId])
      setStock(Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0)
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [published, flower, recordId, screenId, published?.dataVersion])

  const categories = useMemo(() => normalizeFlowerCatalogCategories(flower?.catalogCategories), [flower?.catalogCategories])

  if (!context || !flower || !flower.itemCatalogCategoryFieldId || !flower.itemArtKeyFieldId || !flower.itemRetailPriceFieldId) return null
  const creating = context.scope.formId === flower.catalogCreateFormId
  const formInputs = context.app.nodes.filter((node): node is Extract<AppV2Node, { type: 'input' }> => node.type === 'input'
    && context.app.nodes.some(form => form.id === context.scope.formId && form.type === 'form' && form.childIds.includes(node.id)))
  const errorFor = (fieldId: string | undefined) => {
    const node = formInputs.find(input => input.fieldId === fieldId)
    return node ? context.errors[node.id] : undefined
  }
  const text = (fieldId: string | undefined) => {
    const value = fieldId ? context.values[fieldId] : null
    return value == null ? '' : String(value)
  }

  const categoryField = context.state?.fields.find(field => field.fieldId === flower.itemCatalogCategoryFieldId)
  const choices = categoryField?.choices ?? []
  const choiceByName = new Map(choices.map(choice => [choice.name.trim().toLocaleLowerCase('ru-RU'), choice]))
  const mapped = categories.filter(item => item.kind !== 'bouquets' && choiceByName.has(item.name.trim().toLocaleLowerCase('ru-RU')))
  const unmapped = categories.filter(item => item.kind !== 'bouquets' && !choiceByName.has(item.name.trim().toLocaleLowerCase('ru-RU')))
  const categoryValue = typeof context.values[flower.itemCatalogCategoryFieldId] === 'string'
    ? context.values[flower.itemCatalogCategoryFieldId] as string
    : ''
  const categoryOptions = [
    { value: '', label: 'Без категории' },
    ...mapped.map(item => ({
      value: choiceByName.get(item.name.trim().toLocaleLowerCase('ru-RU'))!.id,
      label: item.hidden ? `${item.name} (скрыта)` : item.name,
    })),
  ]
  const currentChoice = choices.find(choice => choice.id === categoryValue)
  if (categoryValue && currentChoice && !categoryOptions.some(option => option.value === categoryValue)) {
    categoryOptions.push({ value: categoryValue, label: currentChoice.name })
  }

  const artValue = text(flower.itemArtKeyFieldId)
  const artOptions = [
    { value: '', label: 'По названию' },
    ...flowerCatalogArtKeys().map(key => ({ value: key, label: FLOWER_CATALOG_ART_LABELS[key] })),
  ]
  if (artValue && !artOptions.some(option => option.value === artValue)) artOptions.push({ value: artValue, label: artValue })

  const name = text(flower.itemNameFieldId)
  const price = Number(String(text(flower.itemRetailPriceFieldId)).replace(/\s/g, '').replace(',', '.'))
  const cost = Number(String(text(flower.itemCostFieldId)).replace(/\s/g, '').replace(',', '.'))
  const markup = price > 0 && cost > 0 ? Math.round(((price - cost) / cost) * 100) : null
  const visible = flower.itemStorefrontVisibleFieldId ? context.values[flower.itemStorefrontVisibleFieldId] !== false : true

  const pickCategory = (choiceId: string) => {
    context.change(flower.itemCatalogCategoryFieldId!, choiceId || null)
    const choice = choices.find(item => item.id === choiceId)
    const picked = categories.find(item => item.name.trim().toLocaleLowerCase('ru-RU') === (choice?.name ?? '').trim().toLocaleLowerCase('ru-RU'))
    if (creating) context.change(flower.itemTypeFieldId, picked?.kind === 'flowers' ? flower.typeFlower : flower.typePack)
    if (!artValue) {
      const art = flowerCatalogArtForCategoryName(picked?.name)
      if (art) context.change(flower.itemArtKeyFieldId!, art)
    }
  }

  return <div className={ui.flowerCatalogProduct} data-flower-field="catalog-product">
    <div className={ui.flowerCatalogProductHead}>
      <ProductThumb artKey={artValue} name={name} />
      <div className={ui.flowerCatalogProductTitle}>
        <strong>{name.trim() || (creating ? 'Новый товар' : 'Товар')}</strong>
        <span className={ui.flowerWriteoffMeta}>
          {creating
            ? 'Остаток появится после приёмки'
            : stock == null ? 'Загружаем остаток…' : `Остаток ${stock} шт · меняется приёмкой и списанием`}
        </span>
      </div>
    </div>

    <label className={ui.flowerWriteoffBlock} htmlFor={nameId}>
      <span className={ui.flowerWriteoffLabel}>Название</span>
      <input
        id={nameId}
        type="text"
        className={ui.flowerWriteoffNote}
        value={name}
        maxLength={200}
        autoComplete="off"
        aria-invalid={errorFor(flower.itemNameFieldId) ? true : undefined}
        onChange={event => context.change(flower.itemNameFieldId, event.target.value)}
      />
      {errorFor(flower.itemNameFieldId) ? <p role="alert" className={ui.dataError}>{errorFor(flower.itemNameFieldId)}</p> : null}
    </label>

    <div className={ui.flowerCatalogProductGrid}>
      <Select
        label="Категория"
        value={categoryValue}
        options={categoryOptions}
        disabled={context.disabled}
        onValue={pickCategory}
      />
      <Select
        label="Иллюстрация"
        value={artValue}
        options={artOptions}
        disabled={context.disabled}
        onValue={value => context.change(flower.itemArtKeyFieldId!, value || null)}
      />
    </div>
    {unmapped.length ? <p className={ui.hint}>
      Нет варианта в поле «Категория витрины»: {unmapped.map(item => item.name).join(', ')}. Добавьте вариант в таблице «Номенклатура» — иллюстрация подберёт категорию автоматически.
    </p> : null}

    <div className={ui.flowerCatalogProductGrid}>
      <label className={ui.flowerWriteoffBlock}>
        <span className={ui.flowerWriteoffLabel}>Цена на витрине, ₽</span>
        <BuilderV2MoneyInput
          className={ui.flowerWriteoffQty}
          value={context.values[flower.itemRetailPriceFieldId]}
          disabled={context.disabled}
          aria-invalid={errorFor(flower.itemRetailPriceFieldId) ? true : undefined}
          onValueChange={next => context.change(flower.itemRetailPriceFieldId!, next)}
        />
        {errorFor(flower.itemRetailPriceFieldId) ? <p role="alert" className={ui.dataError}>{errorFor(flower.itemRetailPriceFieldId)}</p> : null}
      </label>
      <label className={ui.flowerWriteoffBlock}>
        <span className={ui.flowerWriteoffLabel}>Себестоимость, ₽</span>
        <BuilderV2MoneyInput
          className={ui.flowerWriteoffQty}
          value={context.values[flower.itemCostFieldId]}
          disabled={context.disabled}
          aria-invalid={errorFor(flower.itemCostFieldId) ? true : undefined}
          onValueChange={next => context.change(flower.itemCostFieldId, next)}
        />
        {errorFor(flower.itemCostFieldId) ? <p role="alert" className={ui.dataError}>{errorFor(flower.itemCostFieldId)}</p> : null}
      </label>
    </div>
    {markup != null ? <p className={ui.flowerWriteoffMeta}>
      Наценка {markup} % · маржа {purchaseMoney(price - cost)} с единицы
    </p> : null}

    {flower.itemStorefrontVisibleFieldId ? <Switch
      label="Показывать на витрине"
      checked={visible}
      onChecked={next => context.change(flower.itemStorefrontVisibleFieldId!, next)}
    /> : null}
    {visible && !(price > 0) ? <p className={ui.hint}>Без цены товар не попадёт на витрину.</p> : null}

    {flower.itemDescriptionFieldId ? <label className={ui.flowerWriteoffBlock} htmlFor={descriptionId}>
      <span className={ui.flowerWriteoffLabel}>Описание</span>
      <textarea
        id={descriptionId}
        className={`${ui.flowerWriteoffNote} ${ui.flowerCatalogDescription}`}
        rows={3}
        maxLength={2000}
        value={text(flower.itemDescriptionFieldId)}
        onChange={event => context.change(flower.itemDescriptionFieldId!, event.target.value)}
      />
    </label> : null}

    {flower.itemBarcodeFieldId ? <label className={ui.flowerWriteoffBlock} htmlFor={barcodeId}>
      <span className={ui.flowerWriteoffLabel}>Штрихкод</span>
      <input
        id={barcodeId}
        type="text"
        inputMode="numeric"
        className={ui.flowerWriteoffNote}
        value={text(flower.itemBarcodeFieldId)}
        maxLength={64}
        autoComplete="off"
        onChange={event => context.change(flower.itemBarcodeFieldId!, event.target.value)}
      />
    </label> : null}
  </div>
}
