'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { createPortal } from 'react-dom'
import type { Attachment } from '@tableapp/schema'
import type { AppV2, AppV2Json } from '@tableapp/schema/app-v2'
import type { FlowerOrderNeed, FlowerOrderStatusTarget } from '@/lib/flower-order-assemble'
import {
  loadFlowerTodayAction,
  updatePublishedFlowerOrderStatusAction,
  type FlowerTodayOrderDto,
} from '@/app/flower-order-actions'
import { saveFlowerOrderPhotoAction } from '@/app/flower-extras-actions'
import {
  flowerPhotoStatusLabel,
  flowerPhotoStatusTone,
} from '@/lib/flower-extras-shared'
import { flowerMoney } from '@/lib/flower-money'
import {
  BOARD_COLUMN_LABELS,
  BOARD_COLUMNS,
  flowerOrderCompletionLabel,
  flowerOrderNextStatus,
  flowerOrderRecipientDisplay,
  flowerOrderStatusActionLabel,
  flowerPaymentBadge,
  flowerTodayNow,
  formatCountdown,
  parseFlowerOrderStatusHistory,
  slotStartMs,
} from '@/lib/flower-today-shared'
import { formatRuDate, toIsoDate } from '@/components/ui/format'
import { takeFlowerOrdersSlotFilter } from '@/lib/flower-orders-slot-filter'
import { BuilderV2AttachmentInput } from './attachment-input'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import { useScrollOverflow } from './scroll-overflow'
import { ProtoIcon } from '../prototype/icons'
import css from './flower-orders-board.module.css'

function flowerPublicPhotoLink(slug: string, token: string) {
  return `https://${slug}.scatta.ru/f/${encodeURIComponent(slug)}/photo/${encodeURIComponent(token)}`
}

function formatOrderHistoryLine(line: { at: string; label: string; note: string }) {
  const date = line.at ? new Date(line.at) : null
  const when = date && Number.isFinite(date.getTime())
    ? `${formatRuDate(toIsoDate(date))}, ${date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
    : '—'
  return `${line.label} · ${when}${line.note ? ` — ${line.note}` : ''}`
}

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

function PhotoStatusBadge(props: { order: FlowerTodayOrderDto; withIcon?: boolean }) {
  const label = flowerPhotoStatusLabel(props.order.photoStatus)
  const tone = flowerPhotoStatusTone(props.order.photoStatus)
  if (!label) return null
  return (
    <span className={css.photoBadge} data-tone={tone || undefined} data-flower-photo-status={props.order.photoStatus}>
      {props.withIcon ? <ProtoIcon name="image" size={12} /> : null}
      <span>{label}</span>
    </span>
  )
}

function OrderDetailModal(props: {
  order: FlowerTodayOrderDto | null
  app: AppV2
  screenId: string
  onClose: () => void
  onSaved: () => void
}) {
  const published = usePublishedV2()
  const flower = props.app.flower
  const [photos, setPhotos] = useState<AppV2Json[]>([])
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const canPhoto = props.order && (props.order.status === 'collecting' || props.order.status === 'ready')
    && flower?.orderPhotoFieldId

  useEffect(() => {
    if (!props.order) return
    setPhotos(Array.isArray(props.order.photos) ? props.order.photos as AppV2Json[] : [])
    setLink(props.order.photoToken && published?.slug
      ? flowerPublicPhotoLink(published.slug, props.order.photoToken)
      : '')
    setError('')
    setCopied(false)
    setMenuOpen(false)
  }, [props.order, published?.slug])

  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [menuOpen])

  if (!props.order || typeof document === 'undefined') return null
  const history = parseFlowerOrderStatusHistory(props.order.history)
  const recipient = flowerOrderRecipientDisplay(props.order)
  const payment = flowerPaymentBadge(props.order)
  const photoFieldId = flower?.orderPhotoFieldId || 'photo'

  const upload = published?.slug && flower?.orderPhotoFieldId
    ? async (file: File, signal: AbortSignal): Promise<Attachment> => {
      const body = new FormData()
      body.set('file', file)
      body.set('slug', published.slug)
      let response: Response
      let payload: { ok?: boolean; error?: string; attachment?: unknown }
      try {
        response = await fetch('/api/flower-order-photo', { method: 'POST', body, signal })
        payload = await response.json() as { ok?: boolean; error?: string; attachment?: unknown }
      } catch {
        throw new Error('Не удалось загрузить файл. Проверьте соединение и повторите попытку.')
      }
      if (!response.ok || !payload.ok || !payload.attachment) {
        throw new Error(payload.error || 'Не удалось загрузить файл')
      }
      return payload.attachment as Attachment
    }
    : undefined

  const savePhoto = async (nextPhotos: AppV2Json[], refreshToken = false) => {
    if (!published?.slug || !props.order || !nextPhotos.length) return
    setBusy(true)
    setError('')
    const result = await saveFlowerOrderPhotoAction(published.slug, {
      orderId: props.order.id,
      photos: nextPhotos,
      refreshToken,
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setLink(flowerPublicPhotoLink(published.slug, result.token))
    props.onSaved()
  }

  const copyLink = async () => {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setError('Не удалось скопировать ссылку')
    }
  }

  return createPortal(
    <div className={css.modalBackdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-order-detail-title" data-flower-order-detail>
        <h2 id="flower-order-detail-title">Заказ {props.order.number || '—'}</h2>
        <p>{recipient} · {flowerMoney(props.order.total)} · {payment.label}</p>
        <p>{props.order.composition || 'Без состава'}</p>
        <div className={css.badgeRow}>
          <span className={css.badge} data-tone={payment.tone}>{payment.label}</span>
          <PhotoStatusBadge order={props.order} withIcon />
        </div>
        {props.order.photoStatus === 'change' && props.order.photoComment ? (
          <p className={css.photoComment} data-flower-photo-comment role="status">
            <strong>Клиент просит изменить</strong>
            <span>{props.order.photoComment}</span>
          </p>
        ) : null}

        {canPhoto ? (
          <section className={css.photoBlock} data-flower-order-photo>
            <div className={css.photoHead}>
              <h3>Фото для клиента</h3>
              {photos.length && link ? (
                <div className={css.more} ref={menuRef}>
                  <button
                    type="button"
                    className={css.moreBtn}
                    aria-label="Ещё действия с фото"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    disabled={busy}
                    onClick={() => setMenuOpen(value => !value)}
                  >
                    <ProtoIcon name="more" size={16} />
                  </button>
                  {menuOpen ? (
                    <div className={css.photoMenu} role="menu">
                      <button
                        type="button"
                        role="menuitem"
                        disabled={busy}
                        onClick={() => {
                          setMenuOpen(false)
                          void savePhoto(photos, true)
                        }}
                      >
                        Обновить ссылку
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
            <BuilderV2AttachmentInput
              id={photoFieldId}
              field={{
                nodeId: photoFieldId,
                fieldId: flower!.orderPhotoFieldId!,
                label: 'Фото букета',
                type: 'image',
                required: false,
                readOnly: false,
                supported: true,
                maxCount: 1,
              }}
              value={photos}
              disabled={busy}
              slug={published?.slug}
              upload={upload}
              onChange={value => {
                const next = Array.isArray(value) ? value as AppV2Json[] : []
                setPhotos(next)
                if (next.length) void savePhoto(next)
                else setLink('')
              }}
              onPending={() => {}}
            />
            {error ? <p className={css.error}>{error}</p> : null}
            {link ? (
              <div className={css.linkRow}>
                <span>Ссылка для клиента</span>
                <div className={css.linkField}>
                  <code>{link}</code>
                  <button type="button" className={css.linkCopy} aria-label={copied ? 'Скопировано' : 'Копировать ссылку'} onClick={() => void copyLink()}>
                    <ProtoIcon name={copied ? 'check' : 'copy'} size={16} />
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        ) : null}

        <h3>История статусов</h3>
        {history.length ? (
          <ul className={css.history}>
            {history.map((line, index) => (
              <li key={`${line.at}-${index}`}>{formatOrderHistoryLine(line)}</li>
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

function ConfirmCancelModal(props: {
  order: FlowerTodayOrderDto | null
  pending?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!props.order || typeof document === 'undefined') return null
  return createPortal(
    <div className={css.modalBackdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onCancel() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-cancel-title" data-flower-cancel-modal>
        <h2 id="flower-cancel-title">Отменить заказ {props.order.number || ''}?</h2>
        <p>Если сборка уже списала склад, позиции вернутся в партии.</p>
        <div className={css.modalActions}>
          <button type="button" onClick={props.onCancel} disabled={props.pending}>Назад</button>
          <button type="button" className={css.danger} disabled={props.pending} onClick={props.onConfirm}>
            {props.pending ? 'Отменяем…' : 'Отменить заказ'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function MoreMenu(props: {
  disabled?: boolean
  onCancelOrder: () => void
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDoc = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])
  return (
    <div className={css.more} ref={root}>
      <button
        type="button"
        className={css.moreBtn}
        aria-label="Ещё действия"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={props.disabled}
        onClick={() => setOpen(value => !value)}
      >
        <ProtoIcon name="more" size={16} />
      </button>
      {open ? createPortal(
        <div
          className={css.moreMenu}
          role="menu"
          style={(() => {
            const rect = root.current?.getBoundingClientRect()
            if (!rect) return undefined
            return { top: rect.bottom + 4, left: Math.min(rect.left, window.innerWidth - 180) }
          })()}
        >
          <button
            type="button"
            role="menuitem"
            data-danger
            onClick={() => { setOpen(false); props.onCancelOrder() }}
          >
            Отменить
          </button>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}

function OrderCard(props: {
  order: FlowerTodayOrderDto
  draggable?: boolean
  onOpen: () => void
  onMove: (next: FlowerOrderStatusTarget) => void
  onAskCancel: () => void
  busy: boolean
}) {
  const nowMs = flowerTodayNow().getTime()
  const showCountdown = props.order.status === 'new' || props.order.status === 'collecting' || props.order.status === 'ready'
  const startMs = showCountdown ? slotStartMs(props.order.date, props.order.slot, nowMs) : null
  const countdown = startMs != null ? formatCountdown(startMs, nowMs) : null
  const doneLabel = props.order.status === 'done' ? flowerOrderCompletionLabel(props.order.history) : null
  const recipient = flowerOrderRecipientDisplay(props.order)
  const next = flowerOrderNextStatus(props.order.status)
  const nextLabel = next ? flowerOrderStatusActionLabel(next) : null
  const payment = flowerPaymentBadge(props.order)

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
        <span className={css.cardTop}>
          <strong>{props.order.number || '—'}</strong>
          <span className={css.total}>{flowerMoney(props.order.total)}</span>
        </span>
        <span className={css.muted}>
          {props.order.slot || '—'}
          {countdown ? <> · <span data-overdue={countdown.overdue || undefined}>{countdown.text}</span></> : null}
          {doneLabel ? <> · {doneLabel}</> : null}
        </span>
        <span className={css.muted}>{recipient}</span>
        {props.order.composition ? <p className={css.summary}>{props.order.composition}</p> : null}
      </button>
      <div className={css.badgeRow}>
        <span className={css.badge} data-tone={payment.tone}>{payment.label}</span>
        <PhotoStatusBadge order={props.order} withIcon />
      </div>
      {props.order.status !== 'cancelled' && props.order.status !== 'done' ? (
        <div className={css.cardFoot}>
          {nextLabel && next ? (
            <button type="button" className={css.primaryAction} disabled={props.busy} onClick={() => props.onMove(next)}>
              {nextLabel}
            </button>
          ) : <span />}
          <MoreMenu disabled={props.busy} onCancelOrder={props.onAskCancel} />
        </div>
      ) : null}
    </li>
  )
}

export function FlowerOrdersBoard(props: { app: AppV2; ordersNodeId: string; screenId: string }) {
  const published = usePublishedV2()
  const narrow = useNarrowBoard()
  const boardRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<'board' | 'list'>('board')
  const [showCancelled, setShowCancelled] = useState(false)
  const [slotFilter, setSlotFilter] = useState('')
  const [orders, setOrders] = useState<FlowerTodayOrderDto[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mobileCol, setMobileCol] = useState<FlowerOrderStatusTarget>('new')
  const [detail, setDetail] = useState<FlowerTodayOrderDto | null>(null)
  const [cancelOrder, setCancelOrder] = useState<FlowerTodayOrderDto | null>(null)
  const [shortages, setShortages] = useState<{ orderId: string; next: FlowerOrderStatusTarget; items: FlowerOrderNeed[] } | null>(null)
  const [dragColumn, setDragColumn] = useState<FlowerOrderStatusTarget | null>(null)
  useScrollOverflow(boardRef, [view, showCancelled, slotFilter, orders.length, narrow])

  useEffect(() => {
    const pending = takeFlowerOrdersSlotFilter()
    if (pending) setSlotFilter(pending)
  }, [published?.revision, props.screenId])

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
    () => orders.filter(order => {
      if (showCancelled ? order.status !== 'cancelled' : order.status === 'cancelled') return false
      if (!slotFilter) return true
      return order.slot.trim() === slotFilter.trim()
    }),
    [orders, showCancelled, slotFilter],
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
      setCancelOrder(null)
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

  const columns = showCancelled ? (['cancelled'] as const) : BOARD_COLUMNS

  const renderColumn = (column: FlowerOrderStatusTarget, opts?: { hideTitle?: boolean; droppable?: boolean }) => {
    const list = byColumn.get(column) ?? []
    return (
      <section
        key={column}
        className={css.column}
        data-drop={opts?.droppable && dragColumn === column || undefined}
        onDragOver={opts?.droppable ? event => { event.preventDefault(); setDragColumn(column) } : undefined}
        onDragLeave={opts?.droppable ? () => setDragColumn(value => value === column ? null : value) : undefined}
        onDrop={opts?.droppable ? event => void onDrop(column)(event) : undefined}
        aria-label={BOARD_COLUMN_LABELS[column]}
      >
        {!opts?.hideTitle ? <h3>{BOARD_COLUMN_LABELS[column]} · {list.length}</h3> : null}
        <ul className={css.cards}>
          {list.map(order => (
            <OrderCard
              key={order.id}
              order={order}
              draggable={Boolean(opts?.droppable)}
              busy={busy}
              onOpen={() => setDetail(order)}
              onMove={next => void commitStatus(order.id, next)}
              onAskCancel={() => setCancelOrder(order)}
            />
          ))}
        </ul>
        {!list.length ? <p className={css.dropZone}>Перетащите сюда</p> : null}
      </section>
    )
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
          {slotFilter ? (
            <button
              type="button"
              className={css.chip}
              data-active
              onClick={() => setSlotFilter('')}
              aria-label={`Сбросить фильтр интервала ${slotFilter}`}
            >
              Интервал: {slotFilter} ×
            </button>
          ) : null}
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
                <PhotoStatusBadge order={order} />
              </button>
            ))}
            {!filtered.length ? <p className={css.empty}>Заказов нет</p> : null}
          </div>
        ) : (
          <>
            {narrow ? (
              <>
                <div className={css.tabs} role="tablist" aria-label="Колонки доски">
                  {columns.map(column => (
                    <button
                      key={column}
                      type="button"
                      role="tab"
                      aria-selected={mobileCol === column}
                      data-active={mobileCol === column || undefined}
                      onClick={() => setMobileCol(column)}
                    >
                      {BOARD_COLUMN_LABELS[column]} · {(byColumn.get(column) ?? []).length}
                    </button>
                  ))}
                </div>
                {renderColumn(mobileCol, { hideTitle: true })}
              </>
            ) : (
              <div className={css.boardShell}>
                <div ref={boardRef} className={css.board} data-flower-orders-scroll>
                  {columns.map(column => renderColumn(column, { droppable: true }))}
                </div>
                <span className={css.boardScrollHint} aria-hidden>›</span>
              </div>
            )}
          </>
        )}
      </ListScreenShell>

      <OrderDetailModal
        order={detail}
        app={props.app}
        screenId={props.screenId}
        onClose={() => setDetail(null)}
        onSaved={() => {
          void (async () => {
            await reload()
            setDetail(current => {
              if (!current || !published?.slug) return current
              return null
            })
          })()
        }}
      />
      <ConfirmCancelModal
        order={cancelOrder}
        pending={busy}
        onCancel={() => setCancelOrder(null)}
        onConfirm={() => cancelOrder && void commitStatus(cancelOrder.id, 'cancelled')}
      />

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
