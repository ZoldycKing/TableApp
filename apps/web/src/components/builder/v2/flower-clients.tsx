'use client'

import { useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BuilderThemeContext } from '../prototype/theme-context'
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
import {
  flowerMemorableDateLabel,
  flowerNewId,
  type FlowerMemorableDate,
} from '@/lib/flower-clients-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { DateField, Switch, ruCount } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-clients.module.css'

type Filter = 'all' | 'soon' | 'regular' | 'dormant'
type CardTab = 'contacts' | 'dates' | 'orders' | 'recipients'

const OCCASION_CHIPS = ['День рождения', 'Годовщина', '8 марта', 'День матери'] as const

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
    <div className={css.backdropCentered} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-date-modal-title" data-flower-date-modal>
        <h2 id="flower-date-modal-title">{props.initial ? 'Изменить дату' : 'Памятная дата'}</h2>
        <div className={css.field}>
          <label htmlFor="flower-md-title">Повод</label>
          <input id="flower-md-title" value={title} onChange={event => setTitle(event.target.value)} />
          <div className={css.chips} role="group" aria-label="Быстрый повод">
            {OCCASION_CHIPS.map(chip => (
              <button
                key={chip}
                type="button"
                className={css.chip}
                data-active={title === chip || undefined}
                onClick={() => setTitle(chip)}
              >
                {chip}
              </button>
            ))}
          </div>
          {submitted && !title.trim() ? <span className={css.error}>Укажите повод</span> : null}
        </div>
        <div className={css.field}>
          <label htmlFor="flower-md-for">Для кого</label>
          <input id="flower-md-for" value={forWhom} onChange={event => setForWhom(event.target.value)} placeholder="мама, коллега…" />
        </div>
        <DateField
          label="Дата"
          value={iso}
          onValue={setIso}
          mask={withYear ? 'full' : 'day-month'}
        />
        <div className={css.yearToggle}>
          <Switch label="Указать год" checked={withYear} onChecked={setWithYear} />
        </div>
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
    <div className={css.backdropCentered} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-repeat-title" data-flower-repeat-modal>
        <h2 id="flower-repeat-title">Заказ {props.number}</h2>
        <p className={css.muted}>Выберите дату и интервал для повторного заказа.</p>
        <DateField label="Дата" value={date} onValue={setDate} />
        <div className={css.field}>
          <label>Интервал</label>
          <div className={css.chips} role="radiogroup" aria-label="Интервал">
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

function AutoTextarea(props: {
  id: string
  value: string
  onChange: (value: string) => void
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = '0px'
    el.style.height = `${Math.max(72, el.scrollHeight)}px`
  }, [props.value])
  return (
    <textarea
      ref={ref}
      id={props.id}
      className={css.autoTextarea}
      value={props.value}
      rows={3}
      onChange={event => props.onChange(event.target.value)}
    />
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
  const [tab, setTab] = useState<CardTab>('contacts')
  const [menuId, setMenuId] = useState<string | null>(null)
  const [editingDate, setEditingDate] = useState<FlowerMemorableDate | null | 'new'>(null)
  const [repeat, setRepeat] = useState<{ id: string; number: string } | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [baseline, setBaseline] = useState({ name: '', phone: '', note: '' })

  useEffect(() => {
    if (!published?.slug || props.clientId === 'new') {
      setData(null)
      setName('')
      setPhone('')
      setNote('')
      setDates([])
      setBaseline({ name: '', phone: '', note: '' })
      setTab('contacts')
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
      setBaseline({ name: result.data.name, phone: result.data.phone, note: result.data.note })
    })
  }, [published?.slug, props.clientId])

  const contactsDirty = props.clientId === 'new'
    || name !== baseline.name
    || phone !== baseline.phone
    || note !== baseline.note
  const showSaveFooter = tab === 'contacts' && (props.clientId === 'new' || contactsDirty)

  const persistCard = (nextDates: FlowerMemorableDate[]) => {
    if (!published?.slug || props.clientId === 'new') return
    setPending(true)
    void saveFlowerClientAction(published.slug, {
      clientId: props.clientId,
      name: name || data?.name || '',
      phone: phone || data?.phone || '',
      note,
      dates: nextDates,
      recipients: data?.recipients ?? [],
    }).then(result => {
      setPending(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setDates(nextDates)
      props.onSaved()
    })
  }

  const repeatOrder = (orderId: string) => {
    if (!published?.slug) return
    setPending(true)
    void repeatFlowerOrderAction(published.slug, orderId).then(result => {
      setPending(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setRepeat({ id: result.id, number: result.number })
    })
  }

  if (typeof document === 'undefined') return null
  const title = props.clientId === 'new' ? 'Новый клиент' : (data?.name || name || 'Клиент')
  const kpi = data
    ? `${ruCount(data.orderCount, 'заказ', 'заказа', 'заказов')} · ${data.totalSpentLabel}`
    : null

  return createPortal(
    <div className={css.backdrop} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.drawer} role="dialog" aria-modal="true" aria-labelledby="flower-client-card-title" data-flower-client-card>
        <header className={css.drawerHead}>
          <div className={css.drawerHeadCopy}>
            <h2 id="flower-client-card-title">{title}</h2>
            {kpi ? <p className={css.muted}>{kpi}</p> : null}
          </div>
          <button type="button" className={css.iconBtn} aria-label="Закрыть" onClick={props.onClose}>
            <ProtoIcon name="close" size={18} />
          </button>
        </header>

        {data?.lastOrderId || data?.orders[0] ? (
          <button
            type="button"
            className={css.secondary}
            disabled={!published?.slug || pending}
            onClick={() => repeatOrder(data.lastOrderId || data.orders[0]!.id)}
          >
            Повторить последний заказ
          </button>
        ) : null}

        <div className={css.tabs} role="tablist" aria-label="Разделы карточки">
          {([
            ['contacts', 'Контакты'],
            ['dates', 'Даты'],
            ['orders', 'Заказы'],
            ['recipients', 'Получатели'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              className={css.tab}
              aria-selected={tab === id}
              data-active={tab === id || undefined}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={css.drawerBody}>
          {tab === 'contacts' ? (
            <div className={css.section}>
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
                <AutoTextarea id="flower-client-note" value={note} onChange={setNote} />
              </div>
            </div>
          ) : null}

          {tab === 'dates' ? (
            <div className={css.section}>
              <ul className={css.dateRows}>
                {dates.map(item => (
                  <li key={item.id}>
                    <div className={css.dateCopy}>
                      <strong>{item.title}</strong>
                      <span className={css.muted}>
                        {flowerMemorableDateLabel(item)}
                        {item.forWhom ? ` · ${item.forWhom}` : ''}
                      </span>
                    </div>
                    <div className={css.rowIcons}>
                      <button type="button" className={css.iconBtn} aria-label="Изменить" onClick={() => setEditingDate(item)}>
                        <ProtoIcon name="edit" size={16} />
                      </button>
                      <div className={css.menuWrap}>
                        <button
                          type="button"
                          className={css.iconBtn}
                          aria-label="Ещё"
                          aria-expanded={menuId === item.id}
                          onClick={() => setMenuId(current => current === item.id ? null : item.id)}
                        >
                          <ProtoIcon name="more" size={16} />
                        </button>
                        {menuId === item.id ? (
                          <div className={css.menu} role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              className={css.menuItemDanger}
                              onClick={() => {
                                const next = dates.filter(entry => entry.id !== item.id)
                                setMenuId(null)
                                if (props.clientId === 'new') setDates(next)
                                else persistCard(next)
                              }}
                            >
                              Удалить
                            </button>
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {!dates.length ? <p className={css.emptyInline}>Памятных дат нет</p> : null}
              <button type="button" className={css.secondary} onClick={() => setEditingDate('new')}>Добавить дату</button>
            </div>
          ) : null}

          {tab === 'orders' ? (
            <div className={css.section}>
              <ul className={css.orderRows}>
                {(data?.orders ?? []).map(order => (
                  <li key={order.id}>
                    <div className={css.dateCopy}>
                      <strong>{order.number}</strong>
                      <span className={css.muted}>{order.dayLabel} · {order.totalLabel}</span>
                      <span className={css.muted}>{order.composition || 'Без состава'}</span>
                    </div>
                    <button
                      type="button"
                      className={css.ghost}
                      disabled={!published?.slug || pending}
                      onClick={() => repeatOrder(order.id)}
                    >
                      Повторить
                    </button>
                  </li>
                ))}
              </ul>
              {!data?.orders.length ? <p className={css.emptyInline}>Заказов пока нет</p> : null}
            </div>
          ) : null}

          {tab === 'recipients' ? (
            <div className={css.section}>
              <ul className={css.dateRows}>
                {(data?.recipients ?? []).map(item => (
                  <li key={item.id}>
                    <div className={css.dateCopy}>
                      <strong>{item.name}</strong>
                      <span className={css.muted}>{[item.phone, item.address].filter(Boolean).join(' · ') || '—'}</span>
                    </div>
                  </li>
                ))}
              </ul>
              {!data?.recipients.length ? <p className={css.emptyInline}>Получателей нет</p> : null}
            </div>
          ) : null}
        </div>

        {error ? <p className={css.error} role="alert">{error}</p> : null}
        {showSaveFooter ? (
          <div className={css.drawerFooter}>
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
                  setBaseline({ name, phone, note })
                  props.onSaved()
                  if (props.clientId === 'new') props.onClose()
                })
              }}
            >
              {pending ? 'Сохраняем…' : 'Сохранить'}
            </button>
          </div>
        ) : null}
      </div>

      {editingDate ? (
        <DateModal
          initial={editingDate === 'new' ? null : editingDate}
          onClose={() => setEditingDate(null)}
          onSave={item => {
            const next = dates.some(entry => entry.id === item.id)
              ? dates.map(entry => entry.id === item.id ? item : entry)
              : [...dates, item]
            setEditingDate(null)
            if (props.clientId === 'new') setDates(next)
            else persistCard(next)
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
    const list = items.filter(item => {
      if (filter === 'soon' && !item.soonHoliday) return false
      if (filter === 'regular' && !item.regular) return false
      if (filter === 'dormant' && !item.dormant) return false
      if (!q) return true
      return item.name.toLowerCase().includes(q) || item.phone.toLowerCase().includes(q) || item.phoneDisplay.toLowerCase().includes(q)
    })
    if (filter === 'soon') {
      return [...list].sort((a, b) => {
        if (!a.nearestDate) return 1
        if (!b.nearestDate) return -1
        return a.nearestDate.localeCompare(b.nearestDate) || a.name.localeCompare(b.name, 'ru')
      })
    }
    return list
  }, [items, query, filter])

  return (
    <div className={css.root} data-flower-clients>
      <ListScreenShell
        title="Клиенты"
        meta={loading ? 'Загружаем…' : ruCount(filtered.length, 'клиент', 'клиента', 'клиентов')}
        actions={(
          <>
            <button type="button" className={css.primary} data-add-full onClick={() => setOpenId('new')}>
              Добавить клиента
            </button>
            <button type="button" className={css.primaryIcon} data-add-icon aria-label="Добавить клиента" onClick={() => setOpenId('new')}>
              <ProtoIcon name="plus" size={18} />
            </button>
          </>
        )}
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
  onRepeat: (item: import('@/app/flower-client-actions').FlowerClientHolidayDto) => void
  onDismiss: (item: import('@/app/flower-client-actions').FlowerClientHolidayDto) => void
}) {
  const theme = useContext(BuilderThemeContext)
  const [menuKey, setMenuKey] = useState<string | null>(null)
  const [menuPos, setMenuPos] = useState({ top: 0, right: 0 })
  const menuTriggers = useRef(new Map<string, HTMLButtonElement>())
  const menuId = useId()

  useEffect(() => {
    if (!menuKey) return
    const onPointer = (event: PointerEvent) => {
      const trigger = menuTriggers.current.get(menuKey)
      if (trigger && event.target instanceof Node && trigger.contains(event.target)) return
      const menu = document.getElementById(menuId)
      if (menu && event.target instanceof Node && menu.contains(event.target)) return
      setMenuKey(null)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuKey(null)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuKey, menuId])

  if (!props.holidays.length) return null

  const openMenu = (key: string) => {
    const trigger = menuTriggers.current.get(key)
    if (trigger) {
      const rect = trigger.getBoundingClientRect()
      setMenuPos({ top: rect.bottom + 4, right: Math.max(8, window.innerWidth - rect.right) })
    }
    setMenuKey(current => current === key ? null : key)
  }

  const active = menuKey
    ? props.holidays.find(item => `${item.clientId}-${item.dateId}` === menuKey) || null
    : null

  return (
    <section className={css.holidays} aria-labelledby="flower-holidays-heading" data-flower-client-holidays>
      <h2 id="flower-holidays-heading">Праздники клиентов</h2>
      <ul className={css.holidayRows}>
        {props.holidays.map(item => {
          const key = `${item.clientId}-${item.dateId}`
          const isToday = item.daysUntil <= 0
          return (
            <li key={key} className={css.holidayRow} data-today={isToday || undefined}>
              <button type="button" className={css.holidayCopy} onClick={() => props.onOpenClient(item.clientId)}>
                <strong>{item.clientName}</strong>
                <span className={css.muted}>{item.occasion}</span>
                {item.lastBouquet ? <span className={css.muted}>{item.lastBouquet}</span> : null}
              </button>
              <span className={css.relativeBadge} data-today={isToday || undefined}>{item.relativeLabel}</span>
              <div className={css.holidayActions}>
                {isToday ? (
                  <button type="button" className={css.ghost} onClick={() => props.onRepeat(item)}>
                    Повторить заказ
                  </button>
                ) : null}
                <button
                  type="button"
                  className={css.iconBtn}
                  aria-label="Ещё"
                  aria-expanded={menuKey === key}
                  aria-controls={menuKey === key ? menuId : undefined}
                  ref={node => {
                    if (node) menuTriggers.current.set(key, node)
                    else menuTriggers.current.delete(key)
                  }}
                  onClick={() => openMenu(key)}
                >
                  <ProtoIcon name="more" size={16} />
                </button>
              </div>
            </li>
          )
        })}
      </ul>
      {active && typeof document !== 'undefined'
        ? createPortal(
            <div
              id={menuId}
              className={`${css.menuPortal} ${theme?.className ?? ''}`}
              role="menu"
              data-scheme={theme?.scheme}
              data-brand-scope={theme?.brandScope ? '' : undefined}
              data-flower-app=""
              style={{ ...theme?.style, top: menuPos.top, right: menuPos.right }}
            >
              {active.phoneHref ? (
                <a role="menuitem" href={active.phoneHref} onClick={() => setMenuKey(null)}>
                  Позвонить
                </a>
              ) : null}
              {active.daysUntil > 0 ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuKey(null)
                    props.onRepeat(active)
                  }}
                >
                  Повторить заказ
                </button>
              ) : null}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuKey(null)
                  props.onDismiss(active)
                }}
              >
                Скрыть
              </button>
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}

export { dismissFlowerReminderAction }
