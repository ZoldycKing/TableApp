'use client'

import { useCallback, useEffect, useMemo, useState, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { FlowerOrderNeed } from '@/lib/flower-order-assemble'
import type { FlowerOrderStatusTarget } from '@/lib/flower-order-assemble'
import {
  loadFlowerTodayAction,
  updatePublishedFlowerOrderStatusAction,
  type FlowerTodayOrderDto,
} from '@/app/flower-order-actions'
import { flowerMoney } from '@/lib/flower-money'
import {
  BOARD_COLUMN_LABELS,
  BOARD_COLUMNS,
  flowerOrderNextStatus,
  flowerOrderRecipientDisplay,
  flowerOrderStatusActionLabel,
  flowerTodayNow,
  formatCountdown,
  parseFlowerOrderStatusHistory,
  slotStartMs,
} from '@/lib/flower-today-shared'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-orders-board.module.css'

const NARROW_QUERY = '(max-width: 760px)'

function useNarrowBoard() {
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const media = window.matchMedia(NARROW_QUERY)
    const update = () => setNarrow(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return narrow
}

export function FlowerOrderShortageModal(props: {
  shortages: Pick<FlowerOrderNeed, 'name' | 'qty' | 'available'>[]
  pending?: boolean
  onCancel: () => void
  onForce: () => void
}) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={css.modalBackdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onCancel() }}>
      <ShortageDialog shortages={props.shortages} pending={props.pending} onCancel={props.onCancel} onForce={props.onForce} />
    </div>,
    document.body,
  )
}

function ShortageDialog(props: {
  shortages: Pick<FlowerOrderNeed, 'name' | 'qty' | 'available'>[]
  pending?: boolean
  onCancel: () => void
  onForce: () => void
}) {
  return (
    <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-shortage-title" data-flower-shortage-modal>
      <h2 id="flower-shortage-title">Не хватает на складе</h2>
      <p>Собрать заказ можно, но остатки уйдут в минус.</p>
      <ul className={css.shortageList}>
        {props.shortages.map(item => (
          <li key={item.name}>
            <strong>{item.name}</strong> — нужно {item.qty}, есть {item.available}
          </li>
        ))}
      </ul>
      <div className={css.modalActions}>
        <button type="button" onClick={props.onCancel} disabled={props.pending}>Отмена</button>
        <button type="button" className={css.primary} disabled={props.pending} onClick={props.onForce}>
          {props.pending ? 'Собираем…' : 'Всё равно собрать'}
        </button>
      </div>
    </div>
  )
}

function OrderDetailModal(props: { order: FlowerTodayOrderDto | null; onClose: () => void }) {
  if (!props.order || typeof document === 'undefined') return null
  const history = parseFlowerOrderStatusHistory(props.order.history)
  const recipient = flowerOrderRecipientDisplay(props.order)
  return createPortal(
    <div className={css.modalBackdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-order-detail-title" data-flower-order-detail>
        <h2 id="flower-order-detail-title">Заказ {props.order.number || '—'}</h2>
        <p>{recipient} · {flowerMoney(props.order.total)} · {props.order.paymentLabel}</p>
        <p>{props.order.composition || 'Без состава'}</p>
        <h3>История статусов</h3>
        {history.length ? (
          <ul className={css.history}>
            {history.map((line, index) => (
              <li key={`${line.at}-${index}`}>
                <time>{line.at ? new Date(line.at).toLocaleString('ru-RU') : '—'}</time>
                <strong>{line.label}</strong>
                {line.note ? <span> — {line.note}</span> : null}
              </li>
            ))}
          </ul>
        ) : <p className={css.muted}>Пока нет записей.</p>}
        <div className={css.modalActions}>
          <button type="button" onClick={props.onClose}>Закрыть</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function OrderCard(props: {
  order: FlowerTodayOrderDto
  draggable?: boolean
  onOpen: () => void
  onMove: (next: FlowerOrderStatusTarget) => void
  busy: boolean
}) {
  const nowMs = flowerTodayNow().getTime()
  const startMs = slotStartMs(props.order.date, props.order.slot, nowMs)
  const countdown = startMs != null ? formatCountdown(startMs, nowMs) : null
  const recipient = flowerOrderRecipientDisplay(props.order)
  const next = flowerOrderNextStatus(props.order.status)
  const nextLabel = next ? flowerOrderStatusActionLabel(next) : null
  return (
    <li
      className={css.card}
      data-flower-order-card={props.order.number || props.order.id}
      draggable={props.draggable}
      onDragStart={props.draggable ? (event: DragEvent) => {
        event.dataTransfer.setData('text/plain', props.order.id)
        event.dataTransfer.effectAllowed = 'move'
      } : undefined}
    >
      <button type="button" className={css.cardHead} data-flower-order-card-open onClick={props.onOpen}>
        <strong>{props.order.number || '—'}</strong>
        <span className={css.muted}>
          {props.order.slot || '—'}
          {countdown ? <> · <span data-overdue={countdown.overdue || undefined}>{countdown.text}</span></> : null}
        </span>
        <span className={css.muted}>{recipient}</span>
        <span className={css.muted}>{flowerMoney(props.order.total)}</span>
        <span className={css.badge}>{props.order.paymentLabel}</span>
      </button>
      {props.order.composition ? <p className={css.summary}>{props.order.composition}</p> : null}
      <div className={css.cardFoot}>
        {nextLabel && next ? (
          <button type="button" className={css.action} disabled={props.busy} onClick={() => props.onMove(next)}>
            {nextLabel}
          </button>
        ) : null}
        {props.order.status !== 'cancelled' && props.order.status !== 'done' ? (
          <button type="button" className={css.action} data-danger disabled={props.busy} onClick={() => props.onMove('cancelled')}>
            Отменить
          </button>
        ) : null}
      </div>
    </li>
  )
}

export function FlowerOrdersBoard(props: { app: AppV2; ordersNodeId: string; screenId: string }) {
  const published = usePublishedV2()
  const narrow = useNarrowBoard()
  const [view, setView] = useState<'board' | 'list'>('board')
  const [showCancelled, setShowCancelled] = useState(false)
  const [orders, setOrders] = useState<FlowerTodayOrderDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mobileCol, setMobileCol] = useState<FlowerOrderStatusTarget>('new')
  const [detail, setDetail] = useState<FlowerTodayOrderDto | null>(null)
  const [shortages, setShortages] = useState<{ orderId: string; next: FlowerOrderStatusTarget; items: FlowerOrderNeed[] } | null>(null)
  const [dragColumn, setDragColumn] = useState<FlowerOrderStatusTarget | null>(null)

  const reload = useCallback(async () => {
    if (!published?.slug) {
      setOrders([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    const result = await loadFlowerTodayAction(published.slug)
    if (result.ok) setOrders(result.data.orders)
    else setError(result.error)
    setLoading(false)
  }, [published?.slug])

  useEffect(() => { void reload() }, [reload, published?.revision, published?.dataVersion])

  const filtered = useMemo(
    () => orders.filter(order => showCancelled ? order.status === 'cancelled' : order.status !== 'cancelled'),
    [orders, showCancelled],
  )

  const byColumn = useMemo(() => {
    const map = new Map<FlowerOrderStatusTarget, FlowerTodayOrderDto[]>()
    for (const key of BOARD_COLUMNS) map.set(key, [])
    if (showCancelled) {
      map.set('cancelled', filtered)
      return map
    }
    for (const order of filtered) {
      const bucket = BOARD_COLUMNS.includes(order.status) ? order.status : 'new'
      map.get(bucket)?.push(order)
    }
    return map
  }, [filtered, showCancelled])

  const commitStatus = async (orderId: string, next: FlowerOrderStatusTarget, force = false) => {
    if (!published?.slug) return
    setBusy(true)
    const result = await updatePublishedFlowerOrderStatusAction(published.slug, { orderId, next, forceShortfall: force })
    setBusy(false)
    if (result.ok) {
      setShortages(null)
      published.refresh('Статус обновлён')
      void reload()
      return
    }
    if (result.shortages?.length) {
      setShortages({ orderId, next, items: result.shortages })
      return
    }
    setError(result.error)
  }

  const canDrop = (from: FlowerOrderStatusTarget, to: FlowerOrderStatusTarget) => {
    if (from === to) return false
    if (to === 'cancelled') return from !== 'done' && from !== 'cancelled'
    if (to === 'new') return from !== 'cancelled'
    // Forward one step, or any forward jump that will assemble via «Собирается» path.
    if (from === 'new' && (to === 'collecting' || to === 'ready' || to === 'delivery' || to === 'done')) return true
    return flowerOrderNextStatus(from) === to || BOARD_COLUMNS.indexOf(to) > BOARD_COLUMNS.indexOf(from)
  }

  const onDrop = (column: FlowerOrderStatusTarget) => async (event: DragEvent) => {
    event.preventDefault()
    setDragColumn(null)
    const id = event.dataTransfer.getData('text/plain')
    if (!id) return
    const order = orders.find(item => item.id === id)
    if (!order || !canDrop(order.status, column)) return
    await commitStatus(id, column)
  }

  return (
    <div className={css.root} data-flower-orders-board>
      <ListScreenShell
        title="Заказы"
        meta="Доска статусов и список"
        footer={error ? <p role="alert" className={css.error}>{error}</p> : loading ? <p className={css.status}>Загружаем…</p> : null}
      >
        <div className={css.toolbar}>
          <div className={css.toggle} role="tablist" aria-label="Вид заказов">
            <button type="button" role="tab" aria-selected={view === 'board'} data-active={view === 'board' || undefined} onClick={() => setView('board')}>Доска</button>
            <button type="button" role="tab" aria-selected={view === 'list'} data-active={view === 'list' || undefined} onClick={() => setView('list')}>Список</button>
          </div>
          <button
            type="button"
            className={css.chip}
            data-active={showCancelled || undefined}
            onClick={() => setShowCancelled(value => !value)}
          >
            {showCancelled ? 'Только отменённые' : 'Отменён'}
          </button>
        </div>

        {view === 'list' ? (
          <div className={css.list}>
            {filtered.map(order => (
              <button
                key={order.id}
                type="button"
                className={css.listRow}
                onClick={() => setDetail(order)}
              >
                <strong>{order.number || '—'}</strong>
                <span className={css.muted}>{order.slot || '—'} · {BOARD_COLUMN_LABELS[order.status]}</span>
                <span className={css.muted}>{flowerOrderRecipientDisplay(order)}</span>
                <span className={css.muted}>{flowerMoney(order.total)}</span>
              </button>
            ))}
            {!filtered.length ? <p className={css.empty}>Заказов нет</p> : null}
          </div>
        ) : (
          <>
            {narrow ? (
              <>
                <div className={css.tabs} role="tablist" aria-label="Колонки доски">
                  {[...BOARD_COLUMNS, ...(showCancelled ? (['cancelled'] as const) : [])].map(column => (
                    <button
                      key={column}
                      type="button"
                      role="tab"
                      aria-selected={mobileCol === column}
                      data-active={mobileCol === column || undefined}
                      onClick={() => setMobileCol(column)}
                    >
                      {BOARD_COLUMN_LABELS[column]}
                    </button>
                  ))}
                </div>
                <section className={css.column} aria-label={BOARD_COLUMN_LABELS[mobileCol]}>
                  <h3>{BOARD_COLUMN_LABELS[mobileCol]}</h3>
                  <ul className={css.cards}>
                    {(byColumn.get(mobileCol) ?? []).map(order => (
                      <OrderCard
                        key={order.id}
                        order={order}
                        busy={busy}
                        onOpen={() => setDetail(order)}
                        onMove={next => void commitStatus(order.id, next)}
                      />
                    ))}
                  </ul>
                  {!byColumn.get(mobileCol)?.length ? <p className={css.empty}>Пусто</p> : null}
                </section>
              </>
            ) : (
              <div className={css.board}>
                {(showCancelled ? (['cancelled'] as const) : BOARD_COLUMNS).map(column => (
                  <section
                    key={column}
                    className={css.column}
                    data-drop={dragColumn === column || undefined}
                    onDragOver={event => { event.preventDefault(); setDragColumn(column) }}
                    onDragLeave={() => setDragColumn(value => value === column ? null : value)}
                    onDrop={event => void onDrop(column)(event)}
                    aria-label={BOARD_COLUMN_LABELS[column]}
                  >
                    <h3>{BOARD_COLUMN_LABELS[column]}</h3>
                    <ul className={css.cards}>
                      {(byColumn.get(column) ?? []).map(order => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          draggable
                          busy={busy}
                          onOpen={() => setDetail(order)}
                          onMove={next => void commitStatus(order.id, next)}
                        />
                      ))}
                    </ul>
                    {!byColumn.get(column)?.length ? <p className={css.empty}>Пусто</p> : null}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </ListScreenShell>

      <OrderDetailModal order={detail} onClose={() => setDetail(null)} />

      {shortages ? (
        <FlowerOrderShortageModal
          shortages={shortages.items}
          pending={busy}
          onCancel={() => setShortages(null)}
          onForce={() => void commitStatus(shortages.orderId, shortages.next, true)}
        />
      ) : null}
    </div>
  )
}