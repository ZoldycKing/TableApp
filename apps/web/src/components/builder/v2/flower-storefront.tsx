'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2, AppV2Node, AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { BuilderV2DataPage, BuilderV2ReadScope } from '@/lib/builder-v2-data-types'
import { BuilderV2DataNode } from './data-node'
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
  FLOWER_STOREFRONT_TODAY,
  flowerCartPositionsWord,
  flowerCartTotal,
  flowerStorefrontCategoryMatch,
  type FlowerStorefrontCategory,
} from '@/lib/flower-order-shared'
import { flowerGlyphForComposition } from '@/lib/flower-glyph'
import { purchaseMoney } from '@/lib/purchase-format'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import { ShopQtyStepper } from './shop-storefront'
import ui from './view.module.css'

export { FLOWER_STOREFRONT_TODAY }

const CATEGORIES: { id: FlowerStorefrontCategory; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'roses', label: 'Розы' },
  { id: 'tulips', label: 'Тюльпаны' },
  { id: 'mix', label: 'Микс' },
  { id: 'budget', label: 'Недорого' },
]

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

function bouquetClientLine(row: AppV2Record, flower: NonNullable<AppV2['flower']>) {
  if (!flower.bouquetCompositionFieldId) return ''
  const lines = parseFlowerBouquetLines(row.values[flower.bouquetCompositionFieldId])
  const fromLines = flowerBouquetClientCompositionText(lines)
  if (fromLines) return fromLines
  const raw = flower.bouquetCompositionTextFieldId
    ? String(row.values[flower.bouquetCompositionTextFieldId] ?? '')
    : ''
  return stripPackagingWords(raw)
}

function bouquetPrice(row: AppV2Record, flower: NonNullable<AppV2['flower']>) {
  if (!flower.bouquetPriceFieldId) return 0
  const price = Number(row.values[flower.bouquetPriceFieldId])
  return Number.isFinite(price) && price >= 0 ? price : 0
}

function bouquetAvailable(row: AppV2Record, flower: NonNullable<AppV2['flower']>) {
  if (!flower.bouquetAvailableFieldId) return 0
  const available = Number(row.values[flower.bouquetAvailableFieldId])
  return Number.isFinite(available) ? Math.max(0, Math.trunc(available)) : 0
}

function bouquetName(row: AppV2Record, flower: NonNullable<AppV2['flower']>) {
  if (!flower.bouquetNameFieldId) return 'Букет'
  return String(row.values[flower.bouquetNameFieldId] ?? '').trim() || 'Букет'
}

function maxQtyForAvailable(available: number) {
  return available > 0 ? available : 20
}

function FlowerBouquetThumb({
  name,
  composition,
  size = 'card',
}: {
  name: string
  composition: string
  size?: 'card' | 'detail' | 'line'
}) {
  const glyph = flowerGlyphForComposition(name, composition)
  return (
    <span
      className={ui.flowerStorefrontThumb}
      data-flower={glyph.key}
      data-tint={glyph.key}
      data-size={size}
      aria-hidden
    >
      <span className={ui.flowerStorefrontThumbGlyph} data-tint={glyph.key}>
        <ProtoIcon name={glyph.icon} size={size === 'detail' ? 40 : size === 'line' ? 18 : 28} />
      </span>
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
}: {
  app: AppV2
  node: Extract<AppV2Node, { type: 'collection' }>
  table?: BuilderV2Table
  live: boolean
  scope?: BuilderV2ReadScope
  onCheckout: () => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState<BuilderV2DataPage | undefined>()
  const [pending, setPending] = useState(false)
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
          loading={pending && !(data?.rows.length || page?.rows.length)}
          onCheckout={onCheckout}
        />
      )}
    </BuilderV2DataNode>
  )
}

export function FlowerStorefrontShell({
  app,
  rows,
  loading,
  onCheckout,
}: {
  app: AppV2
  rows: readonly AppV2Record[]
  loading?: boolean
  onCheckout: () => void
}) {
  const flower = app.flower
  const { basket, update } = useFlowerBasket(app.id)
  const [category, setCategory] = useState<FlowerStorefrontCategory>('all')
  const [detail, setDetail] = useState<AppV2Record | null>(null)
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

  const visibleRows = useMemo(() => {
    if (!flower) return []
    return rows.filter(row => {
      const available = bouquetAvailable(row, flower)
      if (available <= 0 && zeroMode === 'hide') return false
      const name = bouquetName(row, flower)
      const composition = bouquetClientLine(row, flower)
      const price = bouquetPrice(row, flower)
      return flowerStorefrontCategoryMatch(category, name, composition, price)
    })
  }, [rows, flower, category, zeroMode])

  if (!flower) return null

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

  const addLine = (row: AppV2Record, qty = 1) => {
    const available = bouquetAvailable(row, flower)
    const max = maxQtyForAvailable(available)
    const name = bouquetName(row, flower)
    const compositionText = bouquetClientLine(row, flower)
    const price = bouquetPrice(row, flower)
    update(addFlowerBasketItem(
      basket.requestId ? basket : readFlowerBasket(app.id),
      { bouquetId: row.id, name, price, compositionText, qty },
      max,
    ))
  }

  const setQty = (row: AppV2Record, qty: number) => {
    const available = bouquetAvailable(row, flower)
    const max = maxQtyForAvailable(available)
    if (qty < 1) {
      update(removeFlowerBasketItem(basket, row.id))
      return
    }
    update(changeFlowerBasketQty(basket, row.id, qty, max))
  }

  return (
    <div className={ui.flowerStorefront} data-flower-storefront>
      <header className={ui.flowerStorefrontHero}>
        <div className={ui.flowerStorefrontHeroRow}>
          <div className={ui.flowerStorefrontHeroCopy}>
            <p className={ui.flowerStorefrontBrand}>{flower.shopName || app.name || 'Цветочный магазин'}</p>
            {flower.shopTagline ? <p className={ui.flowerStorefrontTagline}>{flower.shopTagline}</p> : null}
          </div>
          {positions > 0 ? (
            <button
              type="button"
              className={ui.flowerStorefrontCartPill}
              data-flower-cart-open
              aria-label="Открыть корзину"
              onClick={openCart}
            >
              <ProtoIcon name="gift" size={18} />
              <span>
                {positions} · {purchaseMoney(total)}
              </span>
            </button>
          ) : null}
        </div>
      </header>

      <div className={ui.flowerStorefrontChips} role="tablist" aria-label="Категории">
        {CATEGORIES.map(item => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={category === item.id}
            className={ui.flowerStorefrontChip}
            data-active={category === item.id || undefined}
            onClick={() => setCategory(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading && !rows.length ? (
        <p className={ui.hint} role="status">Загружаем букеты…</p>
      ) : visibleRows.length ? (
        <div className={ui.flowerStorefrontGrid}>
          {visibleRows.map(row => {
            const name = bouquetName(row, flower)
            const composition = bouquetClientLine(row, flower)
            const price = bouquetPrice(row, flower)
            const available = bouquetAvailable(row, flower)
            const max = maxQtyForAvailable(available)
            const inBasket = basket.items.find(item => item.bouquetId === row.id)?.qty ?? 0
            const preorder = available <= 0
            return (
              <article key={row.id} className={ui.flowerStorefrontCard}>
                <button
                  type="button"
                  className={ui.flowerStorefrontCardMedia}
                  onClick={() => setDetail(row)}
                  aria-label={name}
                >
                  <FlowerBouquetThumb name={name} composition={composition} />
                </button>
                <div className={ui.flowerStorefrontCardCopy}>
                  <button type="button" className={ui.flowerStorefrontCardTitle} onClick={() => setDetail(row)}>
                    <strong>{name}</strong>
                  </button>
                  {composition ? <span className={ui.flowerStorefrontCardComposition}>{composition}</span> : null}
                  <span className={ui.flowerStorefrontCardPrice}>{purchaseMoney(price)}</span>
                  {preorder ? <span className={ui.flowerStorefrontBadge}>Под заказ</span> : null}
                  {inBasket > 0 ? (
                    <FlowerCardStepper
                      name={name}
                      qty={inBasket}
                      max={max}
                      onChange={qty => setQty(row, qty)}
                      onRemove={() => update(removeFlowerBasketItem(basket, row.id))}
                    />
                  ) : (
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={event => {
                        event.stopPropagation()
                        addLine(row, 1)
                      }}
                    >
                      В корзину
                    </button>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className={ui.flowerStorefrontEmpty}>
          <p>{category === 'all' ? 'Пока нет букетов на витрине.' : 'В этой категории ничего не нашли.'}</p>
          {category !== 'all' ? (
            <button type="button" className={styles.secondary} onClick={() => setCategory('all')}>
              Показать все
            </button>
          ) : null}
        </div>
      )}

      {positions > 0 ? (
        <div className={ui.flowerStorefrontStickyBar} data-flower-storefront-bar>
          <button type="button" className={styles.primary} onClick={openCart}>
            <span className={ui.flowerStorefrontStickyLabel}>
              {positions} {flowerCartPositionsWord(positions)} · {purchaseMoney(total)} · Оформить
            </span>
          </button>
        </div>
      ) : null}

      {mounted && detail
        ? createPortal(
          <FlowerDetailModal
            row={detail}
            flower={flower}
            basket={basket}
            onClose={() => setDetail(null)}
            onAdd={(qty) => {
              addLine(detail, qty)
            }}
            onChangeQty={(qty) => setQty(detail, qty)}
            onRemove={() => update(removeFlowerBasketItem(basket, detail.id))}
          />,
          document.body,
        )
        : null}

      {mounted && drawerOpen && desktop
        ? createPortal(
          <FlowerCartDrawer
            basket={basket}
            flower={flower}
            onClose={() => setDrawerOpen(false)}
            onCheckout={goCheckout}
            onChangeQty={(bouquetId, qty, max) => {
              if (qty < 1) update(removeFlowerBasketItem(basket, bouquetId))
              else update(changeFlowerBasketQty(basket, bouquetId, qty, max))
            }}
            onRemove={bouquetId => update(removeFlowerBasketItem(basket, bouquetId))}
          />,
          document.body,
        )
        : null}

    </div>
  )
}

function FlowerDetailModal({
  row,
  flower,
  basket,
  onClose,
  onAdd,
  onChangeQty,
  onRemove,
}: {
  row: AppV2Record
  flower: NonNullable<AppV2['flower']>
  basket: FlowerBasket
  onClose: () => void
  onAdd: (qty: number) => void
  onChangeQty: (qty: number) => void
  onRemove: () => void
}) {
  const name = bouquetName(row, flower)
  const composition = bouquetClientLine(row, flower)
  const price = bouquetPrice(row, flower)
  const available = bouquetAvailable(row, flower)
  const max = maxQtyForAvailable(available)
  const inBasket = basket.items.find(item => item.bouquetId === row.id)?.qty ?? 0
  const [qty, setQtyLocal] = useState(inBasket || 1)
  useEffect(() => {
    setQtyLocal(inBasket || 1)
  }, [inBasket, row.id])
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
        <FlowerBouquetThumb name={name} composition={composition} size="detail" />
        <div className={ui.flowerStorefrontModalCopy}>
          <h2>{name}</h2>
          {composition ? <p>{composition}</p> : null}
          <strong className={ui.flowerStorefrontCardPrice}>{purchaseMoney(price)}</strong>
          {available <= 0 ? <span className={ui.flowerStorefrontBadge}>Под заказ</span> : null}
          <div className={ui.flowerStorefrontModalActions}>
            <ShopQtyStepper name={name} qty={qty} max={max} onChange={value => setQtyLocal(Math.max(1, Math.min(max, value)))} />
            {inBasket > 0 ? (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  onChangeQty(qty)
                  onClose()
                }}
              >
                Обновить · {purchaseMoney(price * qty)}
              </button>
            ) : (
              <button
                type="button"
                className={styles.primary}
                onClick={() => {
                  onAdd(qty)
                  onClose()
                }}
              >
                В корзину · {purchaseMoney(price * qty)}
              </button>
            )}
            {inBasket > 0 ? (
              <button type="button" className={styles.secondary} onClick={() => { onRemove(); onClose() }}>
                Убрать
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

function FlowerCartDrawer({
  basket,
  onClose,
  onCheckout,
  onChangeQty,
  onRemove,
}: {
  basket: FlowerBasket
  flower: NonNullable<AppV2['flower']>
  onClose: () => void
  onCheckout: () => void
  onChangeQty: (bouquetId: string, qty: number, max: number) => void
  onRemove: (bouquetId: string) => void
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
          {basket.items.map(item => (
            <li key={item.bouquetId} className={ui.flowerStorefrontDrawerLine}>
              <FlowerBouquetThumb name={item.name} composition={item.compositionText} size="line" />
              <div className={ui.flowerStorefrontDrawerCopy}>
                <strong>{item.name}</strong>
                {item.compositionText ? <small>{item.compositionText}</small> : null}
                <div className={ui.flowerStorefrontDrawerQty}>
                  <ShopQtyStepper
                    name={item.name}
                    qty={item.qty}
                    max={20}
                    onChange={qty => onChangeQty(item.bouquetId, qty, 20)}
                  />
                  <button
                    type="button"
                    className={ui.shopRemove}
                    aria-label={`Удалить: ${item.name}`}
                    onClick={() => onRemove(item.bouquetId)}
                  >
                    <ProtoIcon name="trash" size={18} />
                  </button>
                </div>
              </div>
              <span className={ui.flowerStorefrontDrawerAmount}>{purchaseMoney(item.price * item.qty)}</span>
            </li>
          ))}
        </ul>
        <footer className={ui.flowerStorefrontDrawerFooter}>
          <p className={ui.flowerStorefrontDrawerTotal}>
            <span>Итого</span>
            <strong>{purchaseMoney(total)}</strong>
          </p>
          <button type="button" className={styles.primary} onClick={onCheckout}>
            Оформить
          </button>
        </footer>
      </aside>
    </div>
  )
}
