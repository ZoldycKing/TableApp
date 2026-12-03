'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2 } from '@tableapp/schema/app-v2'
import {
  dismissFlowerReminderAction,
  loadFlowerClientCardAction,
  loadFlowerClientsAction,
  repeatFlowerOrderAction,
  saveFlowerClientAction,
  updateRepeatedOrderScheduleAction,
  type FlowerClientCardDto,
  type FlowerClientListItem,
} from '@/app/flower-client-actions'
import { flowerDeliverySlotLabel, normalizeFlowerDelivery } from '@/lib/flower-delivery'
import { flowerNewId, type FlowerMemorableDate } from '@/lib/flower-clients-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { DateField, ruCount } from '@/components/ui'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-clients.module.css'

type Filter = 'all' | 'soon' | 'regular' | 'dormant'

function DateModal(props: {
  initial: FlowerMemorableDate | null
  onClose: () => void
  onSave: (item: FlowerMemorableDate) => void
}) {
  const [title, setTitle] = useState(props.initial?.title || '')
  const [forWhom, setForWhom] = useState(props.initial?.forWhom || '')
  const [withYear, setWithYear] = useState(props.initial?.year != null)
  const [iso, setIso] = useState(() => {
    if (!props.initial) return `${FLOWER_TODAY_DAY.slice(0, 4)}-12-06`
    const y = props.initial.year ?? Number(FLOWER_TODAY_DAY.slice(0, 4))
    return `${y}-${String(props.initial.month).padStart(2, '0')}-${String(props.initial.day).padStart(2, '0')}`
  })
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={css.backdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-date-modal-title" data-flower-date-modal>
        <h2 id="flower-date-modal-title">{props.initial ? 'Изменить дату' : 'Памятная дата'}</h2>
        <div className={css.field}>
          <label htmlFor="flower-md-title">Повод</label>
          <input id="flower-md-title" value={title} onChange={event => setTitle(event.target.value)} />
          {submitted && !title.trim() ? <span className={css.error}>Укажите повод</span> : null}
        </div>
        <div className={css.field}>
          <label htmlFor="flower-md-for">Для кого</label>
          <input id="flower-md-for" value={forWhom} onChange={event => setForWhom(event.target.value)} placeholder="мама, коллега…" />
        </div>
        <DateField label="Дата" value={iso} onValue={setIso} />
        <button
          type="button"
          className={css.chip}
          data-active={withYear || undefined}
          aria-pressed={withYear}
          onClick={() => setWithYear(value => !value)}
        >
          {withYear ? 'С годом' : 'Без года'}
        </button>
        {error ? <p className={css.error}>{error}</p> : null}
        <div className={css.actions}>
          <button type="button" className={css.secondary} onClick={props.onClose}>Отмена</button>
          <button
            type="button"
            className={css.primary}
            onClick={() => {
              setSubmitted(true)
              const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
              if (!title.trim() || !match) {
                setError('Заполните повод и дату')
                return
              }
              props.onSave({
                id: props.initial?.id || flowerNewId('md'),
                title: title.trim(),
                forWhom: forWhom.trim(),
                year: withYear ? Number(match[1]) : null,
                month: Number(match[2]),
                day: Number(match[3]),
              })
            }}
          >
            Сохранить
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function RepeatScheduleModal(props: {
  app: AppV2
  orderId: string
  number: string
  onClose: () => void
  onDone: () => void
}) {
  const published = usePublishedV2()
  const slots = useMemo(() => {
    const delivery = normalizeFlowerDelivery(props.app.flower?.delivery)
    return delivery.slots.filter(slot => slot.enabled).map(slot => flowerDeliverySlotLabel(slot))
  }, [props.app.flower?.delivery])
  const [date, setDate] = useState(FLOWER_TODAY_DAY)
  const [slot, setSlot] = useState(slots[0] || '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={css.backdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-repeat-title" data-flower-repeat-modal>
        <h2 id="flower-repeat-title">Заказ {props.number}</h2>
        <p className={css.muted}>Выберите дату и интервал для повторного заказа.</p>
        <DateField label="Дата" value={date} onValue={setDate} />
        <div className={css.field}>
          <span>Интервал</span>
          <div className={css.filters} role="radiogroup" aria-label="Интервал">
            {slots.map(item => (
              <button
                key={item}
                type="button"
                className={css.chip}
                data-active={slot === item || undefined}
                aria-pressed={slot === item}
                onClick={() => setSlot(item)}
              >
                {item}
              </button>
            ))}
          </div>
          {submitted && !slot ? <span className={css.error}>Выберите интервал</span> : null}
        </div>
        {error ? <p className={css.error}>{error}</p> : null}
        <div className={css.actions}>
          <button type="button" className={css.secondary} onClick={props.onClose} disabled={pending}>Отмена</button>
          <button
            type="button"
            className={css.primary}
            disabled={pending || !published?.slug}
            onClick={() => {
              setSubmitted(true)
              if (!published?.slug || !slot) return
              setPending(true)
              void updateRepeatedOrderScheduleAction(published.slug, { orderId: props.orderId, date, slot }).then(result => {
                setPending(false)
                if (!result.ok) {
                  setError(result.error)
                  return
                }
                props.onDone()
              })
            }}
          >
            {pending ? 'Сохраняем…' : 'Готово'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function ClientCard(props: {
  app: AppV2
  clientId: string | 'new'
  onClose: () => void
  onSaved: () => void
}) {
  const published = usePublishedV2()
  const [data, setData] = useState<FlowerClientCardDto | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [note, setNote] = useState('')
  const [dates, setDates] = useState<FlowerMemorableDate[]>([])
  const [editingDate, setEditingDate] = useState<FlowerMemorableDate | null | 'new'>(null)
  const [repeat, setRepeat] = useState<{ id: string; number: string } | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!published?.slug || props.clientId === 'new') {
      setData(null)
      setName('')
      setPhone('')
      setNote('')
      setDates([])
      return
    }
    void loadFlowerClientCardAction(published.slug, props.clientId).then(result => {
      if (!result.ok) {
        setError(result.error)
        return
      }
      setData(result.data)
      setName(result.data.name)
      setPhone(result.data.phone)
      setNote(result.data.note)
      setDates(result.data.dates)
    })
  }, [published?.slug, props.clientId])

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={css.backdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.drawer} role="dialog" aria-modal="true" aria-labelledby="flower-client-card-title" data-flower-client-card>
        <h2 id="flower-client-card-title">{props.clientId === 'new' ? 'Новый клиент' : (data?.name || 'Клиент')}</h2>
        {data ? <p className={css.muted}>{ruCount(data.orderCount, 'заказ', 'заказа', 'заказов')} · {data.totalSpentLabel}</p> : null}

        <div className={css.section}>
          <h3>Контакты</h3>
          <div className={css.field}>
            <label htmlFor="flower-client-name">Имя</label>
            <input id="flower-client-name" value={name} onChange={event => setName(event.target.value)} />
            {submitted && !name.trim() ? <span className={css.error}>Укажите имя</span> : null}
          </div>
          <div className={css.field}>
            <label htmlFor="flower-client-phone">Телефон</label>
            <input id="flower-client-phone" value={phone} onChange={event => setPhone(event.target.value)} />
            {submitted && !phone.trim() ? <span className={css.error}>Укажите телефон</span> : null}
          </div>
          <div className={css.field}>
            <label htmlFor="flower-client-note">Заметка</label>
            <textarea id="flower-client-note" value={note} onChange={event => setNote(event.target.value)} />
          </div>
        </div>

        <div className={css.section}>
          <h3>Памятные даты</h3>
          <ul className={css.list}>
            {dates.map(item => (
              <li key={item.id}>
                <strong>{item.title}</strong>
                <span className={css.muted}>
                  {String(item.day).padStart(2, '0')}.{String(item.month).padStart(2, '0')}
                  {item.year != null ? `.${item.year}` : ''}
                  {item.forWhom ? ` · ${item.forWhom}` : ''}
                </span>
                <div className={css.listActions}>
                  <button type="button" className={css.ghost} onClick={() => setEditingDate(item)}>Изменить</button>
                  <button type="button" className={css.danger} onClick={() => setDates(list => list.filter(entry => entry.id !== item.id))}>Удалить</button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className={css.secondary} onClick={() => setEditingDate('new')}>Добавить дату</button>
        </div>

        {data?.recipients.length ? (
          <div className={css.section}>
            <h3>Получатели</h3>
            <ul className={css.list}>
              {data.recipients.map(item => (
                <li key={item.id}>
                  <strong>{item.name}</strong>
                  <span className={css.muted}>{[item.phone, item.address].filter(Boolean).join(' · ') || '—'}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {data?.orders.length ? (
          <div className={css.section}>
            <h3>История заказов</h3>
            <ul className={css.list}>
              {data.orders.map(order => (
                <li key={order.id}>
                  <strong>{order.number}</strong>
                  <span className={css.muted}>{order.dayLabel} · {order.totalLabel}</span>
                  <span className={css.muted}>{order.composition || '—'}</span>
                  <div className={css.listActions}>
                    <button
                      type="button"
                      className={css.ghost}
                      disabled={!published?.slug || pending}
                      onClick={() => {
                        if (!published?.slug) return
                        setPending(true)
                        void repeatFlowerOrderAction(published.slug, order.id).then(result => {
                          setPending(false)
                          if (!result.ok) {
                            setError(result.error)
                            return
                          }
                          setRepeat({ id: result.id, number: result.number })
                        })
                      }}
                    >
                      Повторить заказ
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {error ? <p className={css.error} role="alert">{error}</p> : null}
        <div className={css.actions}>
          <button type="button" className={css.secondary} onClick={props.onClose}>Закрыть</button>
          <button
            type="button"
            className={css.primary}
            disabled={!published?.slug || pending}
            onClick={() => {
              setSubmitted(true)
              if (!published?.slug || !name.trim() || !phone.trim()) return
              setPending(true)
              void saveFlowerClientAction(published.slug, {
                clientId: props.clientId === 'new' ? undefined : props.clientId,
                name,
                phone,
                note,
                dates,
                recipients: data?.recipients ?? [],
              }).then(result => {
                setPending(false)
                if (!result.ok) {
                  setError(result.error)
                  return
                }
                props.onSaved()
                props.onClose()
              })
            }}
          >
            {pending ? 'Сохраняем…' : 'Сохранить'}
          </button>
        </div>
      </div>

      {editingDate ? (
        <DateModal
          initial={editingDate === 'new' ? null : editingDate}
          onClose={() => setEditingDate(null)}
          onSave={item => {
            setDates(list => {
              const exists = list.some(entry => entry.id === item.id)
              return exists ? list.map(entry => entry.id === item.id ? item : entry) : [...list, item]
            })
            setEditingDate(null)
          }}
        />
      ) : null}

      {repeat ? (
        <RepeatScheduleModal
          app={props.app}
          orderId={repeat.id}
          number={repeat.number}
          onClose={() => setRepeat(null)}
          onDone={() => {
            setRepeat(null)
            published?.refresh('Заказ создан')
            if (props.clientId !== 'new' && published?.slug) {
              void loadFlowerClientCardAction(published.slug, props.clientId).then(result => {
                if (result.ok) setData(result.data)
              })
            }
          }}
        />
      ) : null}
    </div>,
    document.body,
  )
}

export function FlowerClientsScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const [items, setItems] = useState<FlowerClientListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [openId, setOpenId] = useState<string | 'new' | null>(null)

  const reload = useCallback(async () => {
    if (!published?.slug) {
      setItems([])
      setLoading(false)
      return
    }
    setLoading(true)
    const result = await loadFlowerClientsAction(published.slug)
    if (result.ok) setItems(result.data)
    else setError(result.error)
    setLoading(false)
  }, [published?.slug])

  useEffect(() => { void reload() }, [reload, published?.revision, published?.dataVersion])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return items.filter(item => {
      if (filter === 'soon' && !item.soonHoliday) return false
      if (filter === 'regular' && !item.regular) return false
      if (filter === 'dormant' && !item.dormant) return false
      if (!q) return true
      return item.name.toLowerCase().includes(q) || item.phone.toLowerCase().includes(q) || item.phoneDisplay.toLowerCase().includes(q)
    })
  }, [items, query, filter])

  return (
    <div className={css.root} data-flower-clients>
      <ListScreenShell
        title="Клиенты"
        meta={loading ? 'Загружаем…' : ruCount(filtered.length, 'клиент', 'клиента', 'клиентов')}
        footer={error ? <p role="alert" className={css.error}>{error}</p> : null}
      >
        <div className={css.toolbar}>
          <input
            className={css.search}
            type="search"
            placeholder="Имя или телефон"
            value={query}
            onChange={event => setQuery(event.target.value)}
            aria-label="Поиск клиентов"
          />
          <div className={css.filters} role="group" aria-label="Фильтры">
            {([
              ['all', 'Все'],
              ['soon', 'Скоро праздник'],
              ['regular', 'Постоянные'],
              ['dormant', 'Давно не заказывали'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={css.chip}
                data-active={filter === id || undefined}
                onClick={() => setFilter(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button type="button" className={css.primary} onClick={() => setOpenId('new')}>Добавить</button>
        </div>

        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead>
              <tr>
                <th>Имя</th>
                <th>Телефон</th>
                <th>Заказы</th>
                <th>Сумма</th>
                <th>Последний</th>
                <th>Ближайшая дата</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(item => (
                <tr key={item.id} onClick={() => setOpenId(item.id)} data-flower-client-row={item.id}>
                  <td className={css.name}>{item.name}</td>
                  <td>{item.phoneDisplay}</td>
                  <td>{item.orderCount}</td>
                  <td>{item.totalSpentLabel}</td>
                  <td>{item.lastOrderLabel}</td>
                  <td>{item.nearestSummary}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && !loading ? <p className={css.empty}>Клиентов нет</p> : null}
        </div>

        <ul className={css.cards}>
          {filtered.map(item => (
            <li key={item.id}>
              <button type="button" className={css.card} onClick={() => setOpenId(item.id)}>
                <strong>{item.name}</strong>
                <span className={css.muted}>{item.phoneDisplay}</span>
                <span className={css.muted}>{ruCount(item.orderCount, 'заказ', 'заказа', 'заказов')} · {item.totalSpentLabel}</span>
                <span className={css.muted}>{item.nearestSummary}</span>
              </button>
            </li>
          ))}
          {!filtered.length && !loading ? <li className={css.empty}>Клиентов нет</li> : null}
        </ul>
      </ListScreenShell>

      {openId ? (
        <ClientCard
          app={app}
          clientId={openId}
          onClose={() => setOpenId(null)}
          onSaved={() => { published?.refresh('Клиент сохранён'); void reload() }}
        />
      ) : null}
    </div>
  )
}

export function FlowerClientHolidaysBlock(props: {
  holidays: import('@/app/flower-client-actions').FlowerClientHolidayDto[]
  onOpenClient: (id: string) => void
  onRepeat: (clientId: string) => void
  onDismiss: (item: import('@/app/flower-client-actions').FlowerClientHolidayDto) => void
}) {
  if (!props.holidays.length) return null
  return (
    <section className={css.holidays} aria-labelledby="flower-holidays-heading" data-flower-client-holidays>
      <h2 id="flower-holidays-heading">Праздники клиентов</h2>
      <ul className={css.list}>
        {props.holidays.map(item => (
          <li key={`${item.clientId}-${item.dateId}`}>
            <button type="button" className={css.ghost} style={{ justifySelf: 'start', paddingInline: 0, border: 0 }} onClick={() => props.onOpenClient(item.clientId)}>
              <strong>{item.clientName}</strong>
            </button>
            <span className={css.muted}>{item.occasion} · {item.dateLabel}</span>
            <span className={css.muted}>Последний букет: {item.lastBouquet}</span>
            <div className={css.listActions}>
              <a className={css.ghost} href={item.phoneHref}>Позвонить</a>
              <button type="button" className={css.ghost} onClick={() => props.onRepeat(item.clientId)}>Повторить заказ</button>
              <button type="button" className={css.secondary} onClick={() => props.onDismiss(item)}>Скрыть</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export { dismissFlowerReminderAction }
