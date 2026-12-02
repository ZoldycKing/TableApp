'use client'
import { useEffect, useId, useState } from 'react'
import { FLOWER_WRITEOFF_REASONS, type FlowerWriteoffReason } from '@/lib/flower-writeoff-shared'
import { useBuilderV2FormContext } from './form-preview'
import { usePublishedV2 } from './published-context'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'

type Hit = { itemId: string; name: string; stock: number }

/** Searchable item + qty + reason chips for flower write-off form. */
export function FlowerWriteoffEditor({ initialItemId }: { initialItemId?: string }) {
  const context = useBuilderV2FormContext()
  const published = usePublishedV2()
  const flower = context?.app.flower
  const searchId = useId()
  const [query, setQuery] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [lookup, setLookup] = useState('')
  const [lookupReady, setLookupReady] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [item, setItem] = useState<Hit | null>(null)
  const [qty, setQty] = useState('1')
  const [reason, setReason] = useState<FlowerWriteoffReason | ''>('')
  const [note, setNote] = useState('')
  const [stockError, setStockError] = useState('')

  const reasonId = (value: FlowerWriteoffReason) => {
    if (!flower) return value
    switch (value) {
      case 'Увял': return flower.reasonWilted
      case 'Брак': return flower.reasonDefect
      case 'Витрина': return flower.reasonDisplay
      case 'Прочее': return flower.reasonOther
    }
  }

  const sync = (next: { item?: Hit | null; qty?: string; reason?: FlowerWriteoffReason | ''; note?: string }) => {
    if (!context || !flower) return
    const nextItem = next.item !== undefined ? next.item : item
    const nextQty = next.qty !== undefined ? next.qty : qty
    const nextReason = next.reason !== undefined ? next.reason : reason
    const nextNote = next.note !== undefined ? next.note : note
    if (next.item !== undefined) setItem(next.item)
    if (next.qty !== undefined) setQty(next.qty)
    if (next.reason !== undefined) setReason(next.reason)
    if (next.note !== undefined) setNote(next.note)

    const qtyNum = Math.round(Number(String(nextQty).replace(/[^\d]/g, '')))
    if (nextItem && Number.isFinite(qtyNum) && qtyNum > nextItem.stock) {
      setStockError(`Нельзя списать больше остатка (${nextItem.stock} шт.)`)
    } else setStockError('')

    context.change(flower.movementItemFieldId, nextItem ? [nextItem.itemId] : [])
    context.change(flower.movementQtyFieldId, Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 1)
    context.change(flower.movementReasonFieldId, nextReason ? reasonId(nextReason) : null)
    context.change(flower.movementNoteFieldId, nextNote)
  }

  useEffect(() => {
    // Header «Списать» opens without itemId (dialog key `new`) — wipe form fields once.
    if (initialItemId) return
    setItem(null)
    setQty('1')
    setReason('')
    setNote('')
    setStockError('')
    if (!context || !flower) return
    context.change(flower.movementItemFieldId, [])
    context.change(flower.movementQtyFieldId, 1)
    context.change(flower.movementReasonFieldId, null)
    context.change(flower.movementNoteFieldId, '')
  }, [initialItemId])

  useEffect(() => {
    if (!initialItemId || !published || !flower || item) return
    const itemsNode = context?.app.nodes.find(node => {
      if (node.type !== 'collection') return false
      const source = context.app.sources.find(entry => entry.id === node.sourceId)
      return Boolean(source && source.tableId === flower.itemsTableId && !source.screenTableId)
    })
    if (!itemsNode) return
    void published.readData({ nodeId: itemsNode.id, screenId: flower.skladScreenId, search: '' }).then(result => {
      if (!result.ok) return
      const row = result.page.rows.find(entry => entry.id === initialItemId)
      if (!row) return
      const stock = Number(row.values[flower.itemStockFieldId])
      sync({
        item: {
          itemId: row.id,
          name: row.display[flower.itemNameFieldId] || 'Позиция',
          stock: Number.isFinite(stock) ? stock : 0,
        },
      })
    }).catch(() => {})
  }, [initialItemId, published?.revision, Boolean(flower), Boolean(item)])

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
          const stock = Number(row.values[flower.itemStockFieldId])
          return {
            itemId: row.id,
            name: row.display[flower.itemNameFieldId] || 'Позиция',
            stock: Number.isFinite(stock) ? stock : 0,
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

  if (!context || !flower) return null

  return <div className={ui.flowerWriteoffEditor} data-flower-field="writeoff">
    <div className={ui.flowerWriteoffBlock}>
      <span className={ui.flowerWriteoffLabel}>Позиция</span>
      <button
        type="button"
        className={ui.flowerItemPick}
        aria-label={item ? `Выбрать позицию: ${item.name}` : 'Выбрать позицию'}
        onClick={() => { setSearchOpen(true); setQuery('') }}
      >
        <strong>{item ? item.name : 'Найти позицию'}</strong>
        <ProtoIcon name="down" size={16} />
      </button>
      {item ? <span className={ui.flowerWriteoffMeta}>В наличии: {item.stock} шт.</span> : null}
    </div>

    {searchOpen ? <div className={ui.purchaseEditorSearchBlock}>
      <label className={ui.purchaseEditorSearch} htmlFor={searchId}>
        <span>Найти позицию</span>
        <input id={searchId} type="search" placeholder="Название" value={query} maxLength={200} autoFocus onChange={event => setQuery(event.target.value)} />
      </label>
      <button type="button" className={styles.textButton} onClick={() => setSearchOpen(false)}>Скрыть поиск</button>
      {hits.length ? <ul className={ui.purchasePicks}>
        {hits.map(hit => <li key={hit.itemId}>
          <button type="button" className={ui.purchasePick} disabled={hit.stock <= 0} onClick={() => {
            sync({ item: hit, qty: hit.stock > 0 ? '1' : qty })
            setSearchOpen(false)
          }}>
            <span className={ui.purchasePickCopy}>
              <strong>{hit.name}</strong>
              <small>{hit.stock} шт.</small>
            </span>
            <span className={ui.purchasePickAction}>{hit.stock <= 0 ? 'Нет остатка' : 'Выбрать'}</span>
          </button>
        </li>)}
      </ul> : <p className={ui.hint}>{lookup || (!lookupReady ? 'Ищем позиции…' : query.trim() ? 'Ничего не нашлось.' : published ? 'Позиции не найдены.' : 'Список откроется в опубликованном приложении.')}</p>}
    </div> : null}

    <label className={ui.flowerWriteoffBlock}>
      <span className={ui.flowerWriteoffLabel}>Количество</span>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className={ui.flowerWriteoffQty}
        value={qty}
        aria-label="Количество"
        onChange={event => sync({ qty: event.target.value.replace(/[^\d]/g, '') })}
      />
    </label>
    {stockError ? <p role="alert" className={ui.dataError}>{stockError}</p> : null}

    <div className={ui.flowerWriteoffBlock}>
      <span className={ui.flowerWriteoffLabel}>Причина</span>
      <div className={ui.flowerReasonChips} role="group" aria-label="Причина списания">
        {FLOWER_WRITEOFF_REASONS.map(option => <button
          key={option}
          type="button"
          className={ui.flowerReasonChip}
          data-active={reason === option || undefined}
          onClick={() => sync({ reason: option })}
        >{option}</button>)}
      </div>
    </div>

    <label className={ui.flowerWriteoffBlock}>
      <span className={ui.flowerWriteoffLabel}>{reason === 'Прочее' ? 'Комментарий *' : 'Комментарий'}</span>
      <input
        type="text"
        className={ui.flowerWriteoffNote}
        value={note}
        maxLength={2000}
        placeholder={reason === 'Прочее' ? 'Опишите причину' : 'Необязательно'}
        onChange={event => sync({ note: event.target.value })}
      />
    </label>
  </div>
}
