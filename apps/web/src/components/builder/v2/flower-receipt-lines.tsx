'use client'
import { useEffect, useId, useRef, useState } from 'react'
import type { AppV2Record } from '@tableapp/schema/app-v2'
import { purchaseMoney } from '@/lib/purchase-format'
import { useBuilderV2FormContext } from './form-preview'
import { usePublishedV2 } from './published-context'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'

type Line = {
  itemId: string
  name: string
  qty: number
  price: number
}

/** Multi-line flower receipt editor. Writes JSON into flower.receiptPayloadFieldId. */
export function FlowerReceiptLinesEditor({ record }: { record?: AppV2Record }) {
  const context = useBuilderV2FormContext()
  const published = usePublishedV2()
  const flower = context?.app.flower
  const searchId = useId()
  const [lines, setLines] = useState<Line[]>([])
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Line[]>([])
  const [lookup, setLookup] = useState('')
  const [lookupReady, setLookupReady] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [replaceId, setReplaceId] = useState<string | null>(null)
  const hydrated = useRef<string | null>(null)
  const payloadId = flower?.receiptPayloadFieldId

  const sync = (next: Line[]) => {
    setLines(next)
    if (!payloadId) return
    context?.change(payloadId, JSON.stringify({
      lines: next.map(line => ({ itemId: line.itemId, qty: line.qty, price: line.price })),
    }))
  }

  useEffect(() => {
    if (!payloadId || !published) return
    const key = record?.id ?? 'new'
    if (hydrated.current === key) return
    hydrated.current = key
    if (!record) {
      sync([])
      return
    }
    const raw = record.values[payloadId]
    if (typeof raw !== 'string' || !raw.trim()) {
      sync([])
      return
    }
    try {
      const parsed = JSON.parse(raw) as { lines?: { itemId?: string; name?: string; qty?: number; price?: number }[] }
      const next = (parsed.lines ?? []).flatMap(line => {
        if (!line.itemId) return []
        const qty = Number(line.qty)
        const price = Number(line.price)
        return [{
          itemId: line.itemId,
          name: line.name?.trim() || 'Позиция',
          qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
          price: Number.isFinite(price) && price >= 0 ? price : 0,
        }]
      })
      sync(next)
    } catch {
      sync([])
    }
  }, [record?.id, published?.revision, payloadId])

  useEffect(() => {
    if (!published || !flower || !searchOpen) return
    const itemsNode = context?.app.nodes.find(node => {
      if (node.type !== 'collection' || node.layout !== 'list') return false
      const source = context.app.sources.find(entry => entry.id === node.sourceId)
      return Boolean(source && source.tableId === flower.itemsTableId && !source.screenTableId)
    }) ?? context?.app.nodes.find(node => {
      if (node.type !== 'collection') return false
      const source = context.app.sources.find(entry => entry.id === node.sourceId)
      return Boolean(source && source.tableId === flower.itemsTableId)
    })
    if (!itemsNode) {
      setLookup('Список позиций недоступен')
      setLookupReady(true)
      return
    }
    setLookupReady(false)
    const timer = setTimeout(() => {
      void published.readData({ nodeId: itemsNode.id, screenId: flower.skladScreenId, search: query.trim() }).then(result => {
        if (!result.ok) {
          setLookup(result.error)
          setHits([])
          setLookupReady(true)
          return
        }
        setLookup('')
        setHits(result.page.rows.slice(0, 8).map(row => {
          const price = Number(row.values[flower.itemCostFieldId])
          return {
            itemId: row.id,
            name: row.display[flower.itemNameFieldId] || 'Позиция',
            qty: 1,
            price: Number.isFinite(price) && price >= 0 ? price : 0,
          }
        }))
        setLookupReady(true)
      }).catch(() => {
        setLookup('Не удалось загрузить позиции')
        setHits([])
        setLookupReady(true)
      })
    }, 120)
    return () => clearTimeout(timer)
  }, [query, searchOpen, published?.revision, published?.dataVersion, flower?.skladScreenId, Boolean(context)])

  if (!context || !flower || !payloadId) return null
  const payloadInput = context.app.nodes.find(node =>
    node.type === 'input'
    && node.fieldId === payloadId
    && context.app.nodes.some(form => form.id === context.scope.formId && form.type === 'form' && form.childIds.includes(node.id)),
  )
  const error = payloadInput ? context.errors[payloadInput.id] : undefined
  const total = lines.reduce((sum, line) => sum + line.qty * line.price, 0)

  const closeSearch = () => {
    setSearchOpen(false)
    setQuery('')
    setReplaceId(null)
  }
  const pick = (hit: Line) => {
    if (replaceId) {
      if (hit.itemId !== replaceId && lines.some(line => line.itemId === hit.itemId)) return
      sync(lines.map(line => line.itemId === replaceId
        ? { ...hit, qty: line.qty, price: hit.price || line.price }
        : line))
      closeSearch()
      return
    }
    if (lines.some(line => line.itemId === hit.itemId)) return
    sync([...lines, hit])
    closeSearch()
  }
  const updateQty = (itemId: string, raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '')
    if (!cleaned) return
    const qty = Math.round(Number(cleaned))
    sync(lines.map(item => item.itemId === itemId
      ? { ...item, qty: Number.isFinite(qty) ? Math.min(1_000_000, Math.max(1, qty)) : item.qty }
      : item))
  }
  const updatePrice = (itemId: string, raw: string) => {
    const cleaned = raw.replace(',', '.').replace(/[^\d.]/g, '')
    if (cleaned === '') {
      sync(lines.map(item => item.itemId === itemId ? { ...item, price: 0 } : item))
      return
    }
    const price = Number(cleaned)
    sync(lines.map(item => item.itemId === itemId
      ? { ...item, price: Number.isFinite(price) ? Math.max(0, price) : item.price }
      : item))
  }

  const addButton = <button
    type="button"
    className={`${styles.secondary} ${ui.flowerBouquetAdd}`}
    onClick={() => { setReplaceId(null); setSearchOpen(true) }}
  >
    <ProtoIcon name="plus" size={16} />
    Добавить позицию
  </button>

  return <div className={ui.purchaseEditor} data-flower-field="lines">
    <div className={ui.purchaseEditorHead}>
      <h3>Позиции</h3>
      {lines.length ? <span className={ui.flowerReceiptHeadTotal}>{lines.length} поз. · {purchaseMoney(total)}</span> : null}
    </div>
    {error ? <p role="alert" className={ui.dataError}>{error}</p> : null}
    {!lines.length && !searchOpen ? <div className={ui.purchaseEditorEmpty}>
      <p>Добавьте позиции в приёмку</p>
      {addButton}
    </div> : null}
    {lines.length ? <>
      <div className={ui.flowerReceiptLinesHeader} aria-hidden="true">
        <span>Позиция</span>
        <span>Кол-во</span>
        <span>Цена, ₽</span>
        <span>Сумма</span>
        <span />
      </div>
      <ul className={ui.purchaseEditorLines}>
        {lines.map(line => <li key={line.itemId} className={`${ui.purchaseEditorLine} ${ui.flowerReceiptLine}`}>
          <div className={ui.purchaseEditorCopy}>
            <button
              type="button"
              className={ui.flowerItemPick}
              aria-label={`Выбрать позицию: ${line.name}`}
              onClick={() => { setReplaceId(line.itemId); setSearchOpen(true); setQuery('') }}
            >
              <strong>{line.name}</strong>
              <ProtoIcon name="down" size={16} />
            </button>
          </div>
          <div className={ui.flowerReceiptFields}>
            <label className={ui.purchaseEditorField} data-field="qty">
              <span>Кол-во</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                value={String(line.qty)}
                aria-label={`Количество: ${line.name}`}
                onChange={event => updateQty(line.itemId, event.target.value)}
              />
            </label>
            <label className={ui.purchaseEditorField} data-field="price">
              <span>Цена</span>
              <span className={ui.flowerPriceField}>
                <input
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  value={line.price ? String(line.price) : ''}
                  placeholder="0"
                  aria-label={`Цена: ${line.name}`}
                  onChange={event => updatePrice(line.itemId, event.target.value)}
                />
                <em aria-hidden="true">₽</em>
              </span>
            </label>
          </div>
          <strong className={ui.purchaseEditorTotal}>{purchaseMoney(line.qty * line.price)}</strong>
          <button
            type="button"
            className={ui.purchaseEditorRemove}
            aria-label={`Убрать ${line.name}`}
            onClick={() => sync(lines.filter(item => item.itemId !== line.itemId))}
          >
            <ProtoIcon name="trash" size={18} />
          </button>
        </li>)}
      </ul>
    </> : null}
    {searchOpen ? <div className={ui.purchaseEditorSearchBlock}>
      <label className={ui.purchaseEditorSearch} htmlFor={searchId}>
        <span>{replaceId ? 'Заменить позицию' : 'Найти позицию'}</span>
        <input
          id={searchId}
          type="search"
          placeholder="Название"
          value={query}
          maxLength={200}
          autoFocus
          onChange={event => setQuery(event.target.value)}
        />
      </label>
      <button type="button" className={styles.textButton} onClick={closeSearch}>Скрыть поиск</button>
      {hits.length ? <ul className={ui.purchasePicks}>
        {hits.map(hit => {
          const taken = !replaceId && lines.some(line => line.itemId === hit.itemId)
            || Boolean(replaceId && hit.itemId !== replaceId && lines.some(line => line.itemId === hit.itemId))
          return <li key={hit.itemId}>
            <button type="button" className={ui.purchasePick} disabled={taken} onClick={() => pick(hit)}>
              <span className={ui.purchasePickCopy}>
                <strong>{hit.name}</strong>
              </span>
              <span className={ui.purchasePickAction}>{taken ? 'Уже в приёмке' : replaceId ? 'Выбрать' : 'Добавить'}</span>
            </button>
          </li>
        })}
      </ul> : <p className={ui.hint}>
        {lookup || (!lookupReady ? 'Ищем позиции…' : query.trim() ? 'Ничего не нашлось. Уточните название.' : published ? 'Позиции не найдены.' : 'Список откроется в опубликованном приложении.')}
      </p>}
    </div> : lines.length ? addButton : null}
    {lines.length ? <div className={`${ui.flowerReceiptTotal} ${ui.flowerReceiptTotalDesktop}`}>
      <span>Итого</span>
      <strong>{purchaseMoney(total)}</strong>
    </div> : null}
  </div>
}
