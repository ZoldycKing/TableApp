'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { listFlowerBouquetStockAction } from '@/app/flower-extras-actions'
import type { FlowerBouquetStockPickItem } from '@/lib/flower-extras'
import { ruCount } from '@/components/ui'
import { usePublishedV2 } from './published-context'
import { ProtoIcon } from '../prototype/icons'
import css from './flower-stock-picker.module.css'

export type FlowerStockPickerHit = FlowerBouquetStockPickItem

export function FlowerStockItemPicker(props: {
  open: boolean
  excludeIds?: readonly string[]
  title?: string
  onClose: () => void
  onPick: (item: FlowerStockPickerHit) => void
}) {
  const published = usePublishedV2()
  const listId = useId()
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [items, setItems] = useState<FlowerStockPickerHit[]>([])
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)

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

  const exclude = useMemo(() => new Set(props.excludeIds ?? []), [props.excludeIds])
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('ru-RU')
    return items
      .filter(item => !exclude.has(item.id))
      .filter(item => !q || item.name.toLocaleLowerCase('ru-RU').includes(q))
  }, [items, exclude, query])

  useEffect(() => {
    setActive(index => (filtered.length ? Math.min(index, filtered.length - 1) : 0))
  }, [filtered.length])

  if (!props.open || typeof document === 'undefined') return null

  const pick = (item: FlowerStockPickerHit) => {
    props.onPick(item)
    props.onClose()
  }

  return createPortal(
    <div
      className={css.backdrop}
      role="presentation"
      data-flower-stock-picker
      onClick={event => { if (event.target === event.currentTarget) props.onClose() }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault()
          props.onClose()
        }
      }}
    >
      <div
        className={css.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${inputId}-title`}
      >
        <div className={css.head}>
          <strong id={`${inputId}-title`}>{props.title || 'Добавить цветок'}</strong>
          <button type="button" className={css.iconBtn} aria-label="Закрыть" onClick={props.onClose}>
            <ProtoIcon name="close" size={16} />
          </button>
        </div>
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
            aria-activedescendant={filtered[active] ? `${listId}-${filtered[active]!.id}` : undefined}
            placeholder="Название"
            value={query}
            maxLength={120}
            onChange={event => { setQuery(event.target.value); setActive(0) }}
            onKeyDown={event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                if (!filtered.length) return
                setActive(index => (index + 1) % filtered.length)
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                if (!filtered.length) return
                setActive(index => (index - 1 + filtered.length) % filtered.length)
              } else if (event.key === 'Enter') {
                event.preventDefault()
                const hit = filtered[active]
                if (hit) pick(hit)
              } else if (event.key === 'Escape') {
                event.preventDefault()
                props.onClose()
              }
            }}
          />
        </label>
        <ul id={listId} className={css.list} role="listbox" aria-label="Позиции склада">
          {!ready ? <li className={css.empty}>Загружаем…</li> : null}
          {ready && error ? <li className={css.empty} role="alert">{error}</li> : null}
          {ready && !error && !filtered.length ? (
            <li className={css.empty}>Ничего не нашлось</li>
          ) : null}
          {filtered.map((item, index) => (
            <li key={item.id} role="option" aria-selected={index === active} id={`${listId}-${item.id}`}>
              <button
                type="button"
                className={css.row}
                data-active={index === active || undefined}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(item)}
              >
                <span className={css.copy}>
                  <strong>
                    {item.name}
                    {item.soon ? <em className={css.badge}>старая партия</em> : null}
                  </strong>
                  <small>
                    {item.stock} шт · {ruCount(item.ageDays, 'день', 'дня', 'дней')} на складе
                  </small>
                </span>
                <span className={css.action}>Добавить</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  )
}
