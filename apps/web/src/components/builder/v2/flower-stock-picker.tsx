'use client'

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { listFlowerBouquetStockAction } from '@/app/flower-extras-actions'
import type { FlowerBouquetStockPickItem, FlowerBouquetStockPickKind } from '@/lib/flower-extras'
import { ruCount } from '@/components/ui'
import { usePublishedV2 } from './published-context'
import { ShopQtyStepper } from './shop-storefront'
import css from './flower-stock-picker.module.css'

export type FlowerStockPickerHit = FlowerBouquetStockPickItem

type ComposedLine = { itemId: string; qty: number; stock: number }

const GROUP_ORDER: FlowerBouquetStockPickKind[] = ['flower', 'greenery', 'wrap']
const GROUP_LABEL: Record<FlowerBouquetStockPickKind, string> = {
  flower: 'Цветы',
  greenery: 'Зелень',
  wrap: 'Упаковка',
}

function ageMeta(item: FlowerStockPickerHit) {
  if (!(item.ageDays >= 1)) return null
  return {
    text: `${ruCount(item.ageDays, 'день', 'дня', 'дней')} на складе`,
    old: item.soon || item.ageDays >= 7,
  }
}

export function FlowerStockItemPicker(props: {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  composed?: readonly ComposedLine[]
  title?: string
  onClose: () => void
  onPick: (item: FlowerStockPickerHit) => void
  onQtyChange?: (itemId: string, qty: number) => void
}) {
  const published = usePublishedV2()
  const listId = useId()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<FlowerStockPickerHit[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const [box, setBox] = useState<{ top: number; left: number; width: number } | null>(null)

  const composedById = useMemo(() => {
    const map = new Map<string, ComposedLine>()
    for (const line of props.composed ?? []) map.set(line.itemId, line)
    return map
  }, [props.composed])

  useEffect(() => {
    if (!props.open) return
    setQuery('')
    setActive(0)
    setReady(false)
    setError('')
    const timer = window.setTimeout(() => inputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [props.open])

  useEffect(() => {
    if (!props.open || !published?.slug) return
    let cancelled = false
    setReady(false)
    void listFlowerBouquetStockAction(published.slug).then(result => {
      if (cancelled) return
      if (!result.ok) {
        setError(result.error)
        setItems([])
        setReady(true)
        return
      }
      setError('')
      setItems(result.items)
      setReady(true)
    })
    return () => { cancelled = true }
  }, [props.open, published?.slug, published?.revision, published?.dataVersion])

  useLayoutEffect(() => {
    if (!props.open) {
      setBox(null)
      return
    }
    const place = () => {
      const anchor = props.anchorRef.current
      if (!anchor) return
      const rect = anchor.getBoundingClientRect()
      const width = Math.min(360, Math.max(rect.width, 280), window.innerWidth - 24)
      let left = rect.left
      if (left + width > window.innerWidth - 12) left = Math.max(12, window.innerWidth - width - 12)
      const top = Math.min(rect.bottom + 6, window.innerHeight - 24)
      setBox({ top, left, width })
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [props.open, props.anchorRef])

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ru-RU')
    return items.filter(item => !q || item.name.toLocaleLowerCase('ru-RU').includes(q))
  }, [items, query])

  const flat = useMemo(() => {
    const rows: { kind: 'group' | 'item'; key: string; label?: string; item?: FlowerStockPickerHit }[] = []
    for (const kind of GROUP_ORDER) {
      const chunk = filtered.filter(item => item.kind === kind)
      if (!chunk.length) continue
      rows.push({ kind: 'group', key: `g-${kind}`, label: GROUP_LABEL[kind] })
      for (const item of chunk) rows.push({ kind: 'item', key: item.id, item })
    }
    return rows
  }, [filtered])

  const itemRows = useMemo(() => flat.filter(row => row.kind === 'item' && row.item).map(row => row.item!), [flat])

  useEffect(() => {
    setActive(index => (itemRows.length ? Math.min(index, itemRows.length - 1) : 0))
  }, [itemRows.length])

  if (!props.open || typeof document === 'undefined' || !box) return null

  const pick = (item: FlowerStockPickerHit) => {
    if (composedById.has(item.id)) return
    props.onPick(item)
  }

  return createPortal(
    <>
      <div
        className={css.dismiss}
        role="presentation"
        data-flower-stock-picker-dismiss
        onClick={props.onClose}
      />
      <div
        ref={popoverRef}
        className={css.popover}
        role="listbox"
        id={listId}
        data-flower-stock-picker
        aria-label={props.title || 'Добавить цветок'}
        style={{ top: box.top, left: box.left, width: box.width }}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            props.onClose()
          }
        }}
      >
        <label className={css.search} htmlFor={inputId}>
          <span className={css.srOnly}>Поиск</span>
          <input
            ref={inputRef}
            id={inputId}
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={itemRows[active] ? `${listId}-${itemRows[active]!.id}` : undefined}
            placeholder="Название"
            value={query}
            maxLength={120}
            onChange={event => { setQuery(event.target.value); setActive(0) }}
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                if (!itemRows.length) return
                setActive(index => (index + 1) % itemRows.length)
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                if (!itemRows.length) return
                setActive(index => (index - 1 + itemRows.length) % itemRows.length)
              } else if (event.key === 'Enter') {
                event.preventDefault()
                const hit = itemRows[active]
                if (hit && !composedById.has(hit.id)) {
                  pick(hit)
                  props.onClose()
                }
              } else if (event.key === 'Escape') {
                event.preventDefault()
                props.onClose()
              }
            }}
          />
        </label>
        <ul className={css.list} aria-label="Позиции склада">
          {!ready ? <li className={css.empty}>Загружаем…</li> : null}
          {ready && error ? <li className={css.empty} role="alert">{error}</li> : null}
          {ready && !error && !itemRows.length ? (
            <li className={css.empty}>Ничего не нашлось</li>
          ) : null}
          {flat.map(row => {
            if (row.kind === 'group') {
              return <li key={row.key} className={css.group} aria-hidden>{row.label}</li>
            }
            const item = row.item!
            const composed = composedById.get(item.id)
            const itemIndex = itemRows.findIndex(entry => entry.id === item.id)
            const age = ageMeta(item)
            return (
              <li
                key={item.id}
                role="option"
                aria-selected={itemIndex === active}
                id={`${listId}-${item.id}`}
              >
                {composed ? (
                  <div
                    className={css.row}
                    data-composed
                    data-active={itemIndex === active || undefined}
                    onMouseEnter={() => setActive(itemIndex)}
                  >
                    <span className={css.copy}>
                      <strong>
                        {item.name}
                        {item.soon ? <em className={css.badge}>старая партия</em> : null}
                      </strong>
                      <small data-old={age?.old || undefined}>
                        {item.stock} шт{age ? ` · ${age.text}` : ''}
                      </small>
                    </span>
                    <span className={css.stepperSlot}>
                      <ShopQtyStepper
                        name={item.name}
                        qty={composed.qty}
                        max={Math.max(1, composed.stock || item.stock)}
                        onChange={qty => props.onQtyChange?.(item.id, Math.min(item.stock, Math.max(1, qty)))}
                      />
                    </span>
                  </div>
                ) : (
                  <button
                    type="button"
                    className={css.row}
                    data-active={itemIndex === active || undefined}
                    onMouseEnter={() => setActive(itemIndex)}
                    onClick={() => { pick(item); props.onClose() }}
                  >
                    <span className={css.copy}>
                      <strong>
                        {item.name}
                        {item.soon ? <em className={css.badge}>старая партия</em> : null}
                      </strong>
                      <small data-old={age?.old || undefined}>
                        {item.stock} шт{age ? ` · ${age.text}` : ''}
                      </small>
                    </span>
                    <span className={css.action}>Добавить</span>
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </>,
    document.body,
  )
}
