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

type PlacementBox = {
  top: number
  left: number
  width: number
  maxHeight: number
  sheet: boolean
}

const GROUP_ORDER: FlowerBouquetStockPickKind[] = ['flower', 'greenery', 'wrap']
const GROUP_LABEL: Record<FlowerBouquetStockPickKind, string> = {
  flower: 'Цветы',
  greenery: 'Зелень',
  wrap: 'Упаковка',
}
const SHEET_MQ = '(max-width: 767px)'
const EDGE = 12
const GAP = 6

function ageMeta(item: FlowerStockPickerHit) {
  if (!(item.ageDays >= 1)) return null
  return {
    text: `${ruCount(item.ageDays, 'день', 'дня', 'дней')} на складе`,
    old: item.soon || item.ageDays >= 7,
  }
}

function contentBox(anchor: HTMLElement) {
  const dialog = anchor.closest('[role="dialog"]')
  if (dialog instanceof HTMLElement) {
    const rect = dialog.getBoundingClientRect()
    const style = window.getComputedStyle(dialog)
    const padL = Number.parseFloat(style.paddingLeft) || 0
    const padR = Number.parseFloat(style.paddingRight) || 0
    // Day-bouquet modal pads the scroll body, not the dialog shell.
    const body = dialog.querySelector('[class*="modalScroll"]')
    if (body instanceof HTMLElement) {
      const bodyRect = body.getBoundingClientRect()
      const bodyStyle = window.getComputedStyle(body)
      const bodyPadL = Number.parseFloat(bodyStyle.paddingLeft) || 0
      const bodyPadR = Number.parseFloat(bodyStyle.paddingRight) || 0
      return {
        left: bodyRect.left + bodyPadL,
        width: Math.max(200, bodyRect.width - bodyPadL - bodyPadR),
      }
    }
    return {
      left: rect.left + padL,
      width: Math.max(200, rect.width - padL - padR),
    }
  }
  const rect = anchor.getBoundingClientRect()
  return { left: rect.left, width: Math.max(rect.width, 280) }
}

function placePopover(anchor: HTMLElement): PlacementBox {
  const sheet = window.matchMedia(SHEET_MQ).matches
  if (sheet) {
    return {
      top: 0,
      left: 0,
      width: window.innerWidth,
      maxHeight: Math.min(window.innerHeight * 0.85, 640),
      sheet: true,
    }
  }
  const anchorRect = anchor.getBoundingClientRect()
  const content = contentBox(anchor)
  const width = Math.min(content.width, window.innerWidth - EDGE * 2)
  let left = content.left
  if (left + width > window.innerWidth - EDGE) left = window.innerWidth - EDGE - width
  if (left < EDGE) left = EDGE

  // Keep the popover inside the viewport and above sticky modal footers.
  let bottomLimit = window.innerHeight - EDGE
  let topLimit = EDGE
  const dialog = anchor.closest('[role="dialog"]')
  if (dialog instanceof HTMLElement) {
    const sticky = dialog.querySelector('[class*="modalSticky"]')
    if (sticky instanceof HTMLElement) {
      const stickyTop = sticky.getBoundingClientRect().top
      if (stickyTop > anchorRect.bottom) bottomLimit = Math.min(bottomLimit, stickyTop - GAP)
    }
    const dialogTop = dialog.getBoundingClientRect().top
    if (dialogTop > topLimit) topLimit = dialogTop + EDGE
  }

  const spaceBelow = Math.max(0, bottomLimit - (anchorRect.bottom + GAP))
  const spaceAbove = Math.max(0, anchorRect.top - GAP - topLimit)
  const preferred = Math.min(420, Math.max(spaceBelow, spaceAbove, 160))
  const placeBelow = spaceBelow >= Math.min(200, preferred) || spaceBelow >= spaceAbove
  if (placeBelow && spaceBelow >= 120) {
    return {
      top: anchorRect.bottom + GAP,
      left,
      width,
      maxHeight: Math.max(120, Math.min(420, spaceBelow)),
      sheet: false,
    }
  }
  const maxHeight = Math.max(120, Math.min(420, spaceAbove || spaceBelow || 160))
  return {
    top: Math.max(topLimit, anchorRect.top - GAP - maxHeight),
    left,
    width,
    maxHeight,
    sheet: false,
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
  const [box, setBox] = useState<PlacementBox | null>(null)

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
    if (!props.open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        props.onClose()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [props.open, props.onClose])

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
      setBox(placePopover(anchor))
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

  const panelStyle = box.sheet
    ? { maxHeight: box.maxHeight }
    : { top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }

  return createPortal(
    <>
      <div
        className={css.dismiss}
        role="presentation"
        data-flower-stock-picker-dismiss
        data-sheet={box.sheet || undefined}
        onClick={props.onClose}
      />
      <div
        ref={popoverRef}
        className={css.popover}
        role="listbox"
        id={listId}
        data-flower-stock-picker
        data-sheet={box.sheet || undefined}
        aria-label={props.title || 'Добавить цветок'}
        style={panelStyle}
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
              return <li key={row.key} className={css.group}>{row.label}</li>
            }
            const item = row.item!
            const composed = composedById.get(item.id)
            const itemIndex = itemRows.findIndex(entry => entry.id === item.id)
            const age = ageMeta(item)
            const meta = `${item.stock} шт${age ? ` · ${age.text}` : ''}`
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
                      <strong title={item.name}>{item.name}</strong>
                      <small data-old={age?.old || undefined}>{meta}</small>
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
                      <strong title={item.name}>{item.name}</strong>
                      <small data-old={age?.old || undefined}>{meta}</small>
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
