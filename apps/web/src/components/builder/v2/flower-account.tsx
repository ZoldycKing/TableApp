'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2 } from '@tableapp/schema/app-v2'
import {
  linkFlowerAccountPhoneAction,
  loadFlowerAccountAction,
  loadFlowerAccountOrderCartAction,
  saveFlowerAccountDatesAction,
  saveFlowerAccountProfileAction,
  saveFlowerAccountRecipientsAction,
  saveFlowerAccountRemindersAction,
  type FlowerAccountOrderDto,
  type FlowerAccountProfileDto,
  type FlowerAccountRemindersMap,
} from '@/app/flower-account-actions'
import {
  flowerMemorableDateLabel,
  flowerNearestMemorable,
  flowerNewId,
  flowerNextMemorableOccurrence,
  type FlowerClientRecipient,
  type FlowerMemorableDate,
} from '@/lib/flower-clients-shared'
import { emptyFlowerBasket, writeFlowerBasket } from '@/lib/flower-basket'
import { parseFlowerCart } from '@/lib/flower-order-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { DateField, EmptyState, Switch, ruCount } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-account.module.css'

export const FLOWER_ACCOUNT_ORDER_PRESET_KEY = 'flower-account-order-preset'

const OCCASION_CHIPS = ['День рождения', 'Годовщина', '8 марта', 'День матери'] as const

function statusTone(label: string): 'green' | 'amber' | 'muted' | 'danger' {
  if (label === 'Выполнен' || label === 'Доставлен') return 'green'
  if (label === 'Отменён') return 'danger'
  if (label === 'Собирается' || label === 'В доставке' || label === 'Новый') return 'amber'
  return 'muted'
}

function dateMetaLine(item: FlowerMemorableDate) {
  const base = flowerMemorableDateLabel(item)
  if (!item.forWhom) return base
  return `${base} · Кому: ${item.forWhom}`
}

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
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-account-date-title">
        <h2 id="flower-account-date-title">{props.initial ? 'Изменить дату' : 'Памятная дата'}</h2>
        <div className={css.field}>
          <label htmlFor="flower-account-md-title">Повод</label>
          <input id="flower-account-md-title" value={title} onChange={event => setTitle(event.target.value)} />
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
          <label htmlFor="flower-account-md-for">Кому</label>
          <input id="flower-account-md-for" value={forWhom} onChange={event => setForWhom(event.target.value)} placeholder="мама, жена, коллега…" />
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
        <div className={css.modalActions}>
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

function RecipientModal(props: {
  initial: FlowerClientRecipient | null
  onClose: () => void
  onSave: (item: FlowerClientRecipient) => void
}) {
  const [name, setName] = useState(props.initial?.name || '')
  const [phone, setPhone] = useState(props.initial?.phone || '')
  const [address, setAddress] = useState(props.initial?.address || '')
  const [error, setError] = useState('')

  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={css.backdropCentered} role="presentation" onClick={event => { if (event.target === event.currentTarget) props.onClose() }}>
      <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-account-rc-title">
        <h2 id="flower-account-rc-title">{props.initial ? 'Изменить получателя' : 'Получатель'}</h2>
        <div className={css.field}>
          <label htmlFor="flower-account-rc-name">Имя</label>
          <input id="flower-account-rc-name" value={name} onChange={event => setName(event.target.value)} />
        </div>
        <div className={css.field}>
          <label htmlFor="flower-account-rc-phone">Телефон</label>
          <input id="flower-account-rc-phone" value={phone} onChange={event => setPhone(event.target.value)} />
        </div>
        <div className={css.field}>
          <label htmlFor="flower-account-rc-address">Адрес</label>
          <input id="flower-account-rc-address" value={address} onChange={event => setAddress(event.target.value)} />
        </div>
        {error ? <p className={css.error}>{error}</p> : null}
        <div className={css.modalActions}>
          <button type="button" className={css.secondary} onClick={props.onClose}>Отмена</button>
          <button
            type="button"
            className={css.primary}
            onClick={() => {
              if (!name.trim()) {
                setError('Укажите имя')
                return
              }
              props.onSave({
                id: props.initial?.id || flowerNewId('rc'),
                name: name.trim(),
                phone: phone.trim(),
                address: address.trim(),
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

function RowMoreMenu(props: {
  onEdit: () => void
  onDelete: () => void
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
            return {
              top: rect.bottom + 4,
              left: Math.min(rect.right - 160, window.innerWidth - 176),
            }
          })()}
        >
          <button type="button" role="menuitem" onClick={() => { setOpen(false); props.onEdit() }}>Изменить</button>
          <button type="button" role="menuitem" data-danger onClick={() => { setOpen(false); props.onDelete() }}>Удалить</button>
        </div>,
        document.body,
      ) : null}
    </div>
  )
}

function PhoneGate(props: {
  slug: string
  initialName: string
  onLinked: (profile: FlowerAccountProfileDto) => void
}) {
  const [phone, setPhone] = useState('')
  const [name, setName] = useState(props.initialName)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div className={css.phoneGate} data-flower-account-phone-gate>
      <p>Укажите телефон один раз — по нему найдём заказы и памятные даты.</p>
      <div className={css.field}>
        <label htmlFor="flower-account-link-name">Имя</label>
        <input id="flower-account-link-name" value={name} onChange={event => setName(event.target.value)} />
      </div>
      <div className={css.field}>
        <label htmlFor="flower-account-link-phone">Телефон</label>
        <input id="flower-account-link-phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="+7 …" />
      </div>
      {error ? <p className={css.error}>{error}</p> : null}
      <button
        type="button"
        className={css.primary}
        disabled={busy}
        onClick={() => {
          setBusy(true)
          setError('')
          void linkFlowerAccountPhoneAction(props.slug, phone, name).then(result => {
            setBusy(false)
            if (!result.ok) {
              setError(result.error)
              return
            }
            props.onLinked(result.data)
          })
        }}
      >
        Сохранить телефон
      </button>
    </div>
  )
}

function goStorefront(app: AppV2, navigate?: (id: string) => void) {
  const id = app.flower?.storefrontScreenId
  if (id && navigate) {
    navigate(id)
    return
  }
  if (id) {
    window.location.href = `/a/${encodeURIComponent(app.slug)}?screen=${encodeURIComponent(id)}`
    return
  }
  window.location.href = `/a/${encodeURIComponent(app.slug)}`
}

function canRepeatOrder(statusLabel: string) {
  return statusLabel === 'Доставлен' || statusLabel === 'Выполнен'
}

function CompositionList({ order }: { order: FlowerAccountOrderDto }) {
  const [expanded, setExpanded] = useState(false)
  const cart = parseFlowerCart(order.cartJson)
  const lines = cart.items.length
    ? cart.items
    : order.composition
      ? [{ name: order.composition, qty: 1, compositionText: '', kind: 'bouquet' as const, productId: '', price: 0 }]
      : []
  if (!lines.length) return null
  const visible = expanded ? lines : lines.slice(0, 3)
  const rest = lines.length - visible.length
  return (
    <div className={css.compositionList}>
      <ul>
        {visible.map((line, index) => (
          <li key={`${line.productId || line.name}-${index}`}>
            <span className={css.lineTitle}>
              {line.name}
              {line.qty > 1 ? ` × ${line.qty}` : ''}
            </span>
            {line.kind === 'bouquet' && line.compositionText ? (
              <span className={css.lineStem}>{line.compositionText}</span>
            ) : null}
          </li>
        ))}
      </ul>
      {rest > 0 && !expanded ? (
        <button type="button" className={css.moreLines} onClick={() => setExpanded(true)}>
          ещё {rest}
        </button>
      ) : null}
    </div>
  )
}

function OrderCard(props: {
  app: AppV2
  order: FlowerAccountOrderDto
  onRepeat: (order: FlowerAccountOrderDto) => void
  busy: boolean
}) {
  const slug = props.app.slug
  const photoActive = Boolean(
    props.order.photoToken
    && (props.order.photoStatus === 'sent' || props.order.photoStatus === 'confirmed' || props.order.photoStatus === 'change'),
  )
  const photoHref = props.order.photoToken
    ? `/f/${encodeURIComponent(slug)}/photo/${encodeURIComponent(props.order.photoToken)}`
    : null
  const metaParts = [props.order.dayLabel, props.order.slotLabel, props.order.totalLabel].filter(Boolean)
  const showRepeat = canRepeatOrder(props.order.statusLabel)
  const realPhoto = Boolean(props.order.photoToken && props.order.photoUrl)
  const repeatBtn = (placement: 'desktop' | 'mobile') => (
    <button
      type="button"
      className={`${css.repeatBtn} ${placement === 'desktop' ? css.repeatDesktop : css.repeatMobile}`}
      disabled={props.busy}
      data-flower-repeat-order={placement}
      onClick={() => props.onRepeat(props.order)}
    >
      Повторить
    </button>
  )
  return (
    <li className={css.card} data-flower-order-card>
      <div className={css.thumb} aria-hidden data-empty={!realPhoto || undefined}>
        {realPhoto
          ? <img src={props.order.photoUrl!} alt="" loading="lazy" />
          : <span className={css.thumbPlaceholder}><ProtoIcon name="flower2" size={26} /></span>}
      </div>
      <div className={css.body}>
        <div className={css.head}>
          <span className={css.number}>{props.order.number}</span>
          <span
            className={css.badge}
            data-tone={statusTone(props.order.statusLabel)}
            data-flower-order-status={props.order.statusLabel}
          >
            {props.order.statusLabel}
          </span>
          {showRepeat ? repeatBtn('desktop') : null}
        </div>
        <span className={css.meta}>
          {metaParts.map((part, index) => (
            <span key={`${part}-${index}`}>
              {index > 0 ? <span className={css.metaSep} aria-hidden> · </span> : null}
              <span className={css.metaSeg}>{part}</span>
            </span>
          ))}
        </span>
        <CompositionList order={props.order} />
        <div className={css.actions}>
          {photoActive && photoHref ? (
            <a
              className={css.photoLink}
              href={photoHref}
              target="_blank"
              rel="noreferrer"
              data-flower-photo-link
            >
              Фото букета — посмотреть
            </a>
          ) : null}
          {showRepeat ? repeatBtn('mobile') : null}
        </div>
      </div>
    </li>
  )
}

function useAccountProfile(slug: string | undefined) {
  const [profile, setProfile] = useState<FlowerAccountProfileDto | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (!slug) return
    let cancelled = false
    setLoading(true)
    void loadFlowerAccountAction(slug).then(result => {
      if (cancelled) return
      setLoading(false)
      if (!result.ok) {
        setError(result.error)
        return
      }
      setProfile(result.data)
      setError('')
    })
    return () => { cancelled = true }
  }, [slug])
  return { profile, setProfile, error, setError, loading }
}

export function FlowerAccountOrdersScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const slug = published?.slug
  const { profile, setProfile, error, loading } = useAccountProfile(slug)
  const [busyId, setBusyId] = useState('')
  const [actionError, setActionError] = useState('')

  const repeat = (order: FlowerAccountOrderDto) => {
    if (!slug || !published) return
    setBusyId(order.id)
    setActionError('')
    void loadFlowerAccountOrderCartAction(slug, order.id).then(result => {
      setBusyId('')
      if (!result.ok) {
        setActionError(result.error)
        return
      }
      writeFlowerBasket(app.id, {
        ...emptyFlowerBasket(),
        items: result.items,
      })
      if (app.flower?.checkoutScreenId) published.navigate(app.flower.checkoutScreenId)
    })
  }

  const meta = profile && !profile.needsPhone
    ? ruCount(profile.orders.length, 'заказ', 'заказа', 'заказов')
    : undefined

  return (
    <div className={css.root} data-flower-account-orders>
      <ListScreenShell title="Мои заказы" meta={meta}>
        {loading ? <p className={css.empty}>Загружаем заказы…</p> : null}
        {error ? <p className={css.error}>{error}</p> : null}
        {profile?.needsPhone && slug ? (
          <PhoneGate slug={slug} initialName={profile.name} onLinked={setProfile} />
        ) : null}
        {profile && !profile.needsPhone && !profile.orders.length ? (
          <EmptyState
            align="center"
            title="Пока нет заказов"
            hint="Выберите букет на витрине — здесь появится история."
            icon={<span className={css.thumbPlaceholder}><ProtoIcon name="flower2" size={28} /></span>}
            action={(
              <button type="button" className={css.primary} onClick={() => goStorefront(app, published?.navigate)}>
                В магазин
              </button>
            )}
          />
        ) : null}
        {profile && profile.orders.length ? (
          <ul className={css.list}>
            {profile.orders.map(order => (
              <OrderCard
                key={order.id}
                app={app}
                order={order}
                busy={busyId === order.id}
                onRepeat={repeat}
              />
            ))}
          </ul>
        ) : null}
        {actionError ? <p className={css.error}>{actionError}</p> : null}
      </ListScreenShell>
    </div>
  )
}

export function FlowerAccountDatesScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const slug = published?.slug
  const { profile, setProfile, error, loading } = useAccountProfile(slug)
  const [dates, setDates] = useState<FlowerMemorableDate[]>([])
  const [recipients, setRecipients] = useState<FlowerClientRecipient[]>([])
  const [reminders, setReminders] = useState<FlowerAccountRemindersMap>({})
  const [editingDate, setEditingDate] = useState<FlowerMemorableDate | null | undefined>(undefined)
  const [editingRecipient, setEditingRecipient] = useState<FlowerClientRecipient | null | undefined>(undefined)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!profile) return
    setDates(profile.dates)
    setRecipients(profile.recipients)
    setReminders(profile.reminders)
  }, [profile])

  const persistDates = (next: FlowerMemorableDate[]) => {
    if (!slug) return
    setDates(next)
    setSaveError('')
    void saveFlowerAccountDatesAction(slug, next).then(result => {
      if (!result.ok) setSaveError(result.error)
      else setProfile(current => current ? { ...current, dates: next } : current)
    })
  }

  const persistRecipients = (next: FlowerClientRecipient[]) => {
    if (!slug) return
    setRecipients(next)
    setSaveError('')
    void saveFlowerAccountRecipientsAction(slug, next).then(result => {
      if (!result.ok) setSaveError(result.error)
      else setProfile(current => current ? { ...current, recipients: next } : current)
    })
  }

  const persistReminders = (next: FlowerAccountRemindersMap) => {
    if (!slug) return
    setReminders(next)
    setSaveError('')
    void saveFlowerAccountRemindersAction(slug, next).then(result => {
      if (!result.ok) setSaveError(result.error)
      else setProfile(current => current ? { ...current, reminders: next } : current)
    })
  }

  const orderForDate = (item: FlowerMemorableDate) => {
    const nextDay = flowerNextMemorableOccurrence(item)
    const matchRecipient = recipients.find(entry =>
      item.forWhom
      && entry.name.toLocaleLowerCase('ru-RU').includes(item.forWhom.toLocaleLowerCase('ru-RU')),
    ) || recipients[0]
    try {
      sessionStorage.setItem(FLOWER_ACCOUNT_ORDER_PRESET_KEY, JSON.stringify({
        date: nextDay,
        recipientName: matchRecipient?.name || item.forWhom || '',
        recipientPhone: matchRecipient?.phone || '',
        address: matchRecipient?.address || '',
      }))
    } catch { /* ignore */ }
    goStorefront(app, published?.navigate)
  }

  return (
    <div className={css.root} data-flower-account-dates>
      <ListScreenShell title="Памятные даты">
        {loading ? <p className={css.empty}>Загружаем…</p> : null}
        {error ? <p className={css.error}>{error}</p> : null}
        {profile?.needsPhone && slug ? (
          <PhoneGate slug={slug} initialName={profile.name} onLinked={setProfile} />
        ) : null}
        {profile && !profile.needsPhone ? (
          <>
            <section className={css.section}>
              <div className={css.sectionHead}>
                <h3>Даты</h3>
                <button type="button" className={css.secondary} onClick={() => setEditingDate(null)}>Добавить</button>
              </div>
              {!dates.length ? (
                <EmptyState
                  align="center"
                  title="Нет памятных дат"
                  hint="Добавьте день рождения или годовщину — напомним заранее."
                  action={(
                    <button type="button" className={css.secondary} onClick={() => setEditingDate(null)}>
                      Добавить дату
                    </button>
                  )}
                />
              ) : (
                <ul className={css.list}>
                  {(() => {
                    const nearestId = flowerNearestMemorable(dates)?.id
                    return dates.map(item => {
                      const remindOn = Boolean(reminders[item.id]?.remindDays)
                      const isNearest = item.id === nearestId
                      return (
                        <li key={item.id} className={css.dateCard}>
                          <div className={css.dateTop}>
                            <strong>{item.title}</strong>
                            <RowMoreMenu
                              onEdit={() => setEditingDate(item)}
                              onDelete={() => persistDates(dates.filter(entry => entry.id !== item.id))}
                            />
                          </div>
                          <span className={css.meta}>{dateMetaLine(item)}</span>
                          <div className={css.dateActions}>
                            <div className={css.remindRow}>
                              <Switch
                                label="Напомнить за 3 дня"
                                checked={remindOn}
                                onChecked={checked => {
                                  const next = { ...reminders }
                                  if (checked) next[item.id] = { remindDays: 3 }
                                  else delete next[item.id]
                                  persistReminders(next)
                                }}
                              />
                            </div>
                            <button
                              type="button"
                              className={isNearest ? css.primary : css.secondary}
                              data-flower-order-for-date
                              data-primary={isNearest || undefined}
                              onClick={() => orderForDate(item)}
                            >
                              Заказать букет к дате
                            </button>
                          </div>
                        </li>
                      )
                    })
                  })()}
                </ul>
              )}
            </section>

            <section className={`${css.section} ${css.recipientsSection}`}>
              <div className={css.sectionHead}>
                <h3>Получатели и адреса</h3>
                <button type="button" className={css.secondary} onClick={() => setEditingRecipient(null)}>Добавить</button>
              </div>
              {!recipients.length ? <p className={css.emptyInline}>Сохранённых получателей пока нет</p> : (
                <ul className={css.list}>
                  {recipients.map(item => (
                    <li key={item.id} className={css.recipientCard}>
                      <div className={css.dateTop}>
                        <strong>{item.name}</strong>
                        <RowMoreMenu
                          onEdit={() => setEditingRecipient(item)}
                          onDelete={() => persistRecipients(recipients.filter(entry => entry.id !== item.id))}
                        />
                      </div>
                      {item.phone ? <span className={css.meta}>{item.phone}</span> : null}
                      {item.address ? <span className={css.meta}>{item.address}</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : null}
        {saveError ? <p className={css.error}>{saveError}</p> : null}
      </ListScreenShell>

      {editingDate !== undefined ? (
        <DateModal
          initial={editingDate}
          onClose={() => setEditingDate(undefined)}
          onSave={item => {
            const next = editingDate
              ? dates.map(entry => entry.id === item.id ? item : entry)
              : [...dates, item]
            setEditingDate(undefined)
            persistDates(next)
            if (!editingDate) {
              persistReminders({ ...reminders, [item.id]: { remindDays: 3 } })
            }
          }}
        />
      ) : null}
      {editingRecipient !== undefined ? (
        <RecipientModal
          initial={editingRecipient}
          onClose={() => setEditingRecipient(undefined)}
          onSave={item => {
            const next = editingRecipient
              ? recipients.map(entry => entry.id === item.id ? item : entry)
              : [...recipients, item]
            setEditingRecipient(undefined)
            persistRecipients(next)
          }}
        />
      ) : null}
    </div>
  )
}

export function FlowerAccountProfileScreen({ app }: { app: AppV2 }) {
  void app
  const published = usePublishedV2()
  const slug = published?.slug
  const { profile, setProfile, error, loading } = useAccountProfile(slug)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [busy, setBusy] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!profile) return
    setName(profile.name)
    setPhone(profile.phone)
  }, [profile])

  const dirty = Boolean(profile) && (
    name.trim() !== (profile?.name || '').trim()
    || phone.trim() !== (profile?.phone || '').trim()
  )

  return (
    <div className={css.root} data-flower-account-profile>
      <ListScreenShell title="Профиль" meta="Имя и телефон для заказов">
        {loading ? <p className={css.empty}>Загружаем…</p> : null}
        {error ? <p className={css.error}>{error}</p> : null}
        {profile?.needsPhone && slug ? (
          <PhoneGate slug={slug} initialName={profile.name} onLinked={setProfile} />
        ) : null}
        {profile && !profile.needsPhone ? (
          <section className={css.profileCard}>
            <div className={css.field}>
              <label htmlFor="flower-account-profile-name">Имя</label>
              <input id="flower-account-profile-name" value={name} onChange={event => setName(event.target.value)} />
            </div>
            <div className={css.field}>
              <label htmlFor="flower-account-profile-phone">Телефон</label>
              <input id="flower-account-profile-phone" type="tel" value={phone} onChange={event => setPhone(event.target.value)} />
            </div>
            <div className={css.field}>
              <label htmlFor="flower-account-profile-email">Почта</label>
              <input id="flower-account-profile-email" value={profile.email} readOnly disabled />
              <p className={css.fieldHint}>На эту почту приходит код для входа</p>
            </div>
            {saveError ? <p className={css.error}>{saveError}</p> : null}
            {saved ? <p className={css.ok} role="status">Сохранено</p> : null}
            <button
              type="button"
              className={css.primary}
              disabled={busy || !slug || !dirty}
              onClick={() => {
                if (!slug || !dirty) return
                setBusy(true)
                setSaveError('')
                setSaved(false)
                void saveFlowerAccountProfileAction(slug, { name, phone }).then(result => {
                  setBusy(false)
                  if (!result.ok) {
                    setSaveError(result.error)
                    return
                  }
                  setProfile(result.data)
                  setSaved(true)
                })
              }}
            >
              Сохранить
            </button>
          </section>
        ) : null}
      </ListScreenShell>
    </div>
  )
}
