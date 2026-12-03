'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2 } from '@tableapp/schema/app-v2'
import {
  linkFlowerAccountPhoneAction,
  loadFlowerAccountAction,
  loadFlowerAccountOrderCartAction,
  saveFlowerAccountDatesAction,
  saveFlowerAccountRecipientsAction,
  type FlowerAccountOrderDto,
  type FlowerAccountProfileDto,
} from '@/app/flower-account-actions'
import {
  flowerMemorableDateLabel,
  flowerNewId,
  type FlowerClientRecipient,
  type FlowerMemorableDate,
} from '@/lib/flower-clients-shared'
import { flowerPhotoStatusTone } from '@/lib/flower-extras-shared'
import { emptyFlowerBasket, writeFlowerBasket } from '@/lib/flower-basket'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { DateField, Switch } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-account.module.css'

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
          <label htmlFor="flower-account-md-for">Для кого</label>
          <input id="flower-account-md-for" value={forWhom} onChange={event => setForWhom(event.target.value)} placeholder="мама, коллега…" />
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

function OrderCard(props: {
  app: AppV2
  order: FlowerAccountOrderDto
  onRepeat: (order: FlowerAccountOrderDto) => void
  busy: boolean
}) {
  const tone = flowerPhotoStatusTone(props.order.photoStatus)
  return (
    <li className={css.card}>
      <div className={css.thumb} aria-hidden>
        {props.order.photoUrl
          ? <img src={props.order.photoUrl} alt="" loading="lazy" />
          : <ProtoIcon name="heart" size={22} />}
      </div>
      <div className={css.body}>
        <div className={css.head}>
          <span className={css.number}>{props.order.number}</span>
          <span className={css.meta}>{props.order.dayLabel} · {props.order.totalLabel}</span>
        </div>
        {props.order.composition ? <p className={css.composition}>{props.order.composition}</p> : null}
        {props.order.photoStatusLabel ? (
          <span className={css.badge} data-tone={tone || undefined} data-flower-photo-status={props.order.photoStatus}>
            {props.order.photoStatusLabel}
          </span>
        ) : null}
        <div className={css.actions}>
          <button
            type="button"
            className={css.secondary}
            disabled={props.busy}
            data-flower-repeat-order
            onClick={() => props.onRepeat(props.order)}
          >
            Повторить заказ
          </button>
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

  return (
    <div className={css.root} data-flower-account-orders>
      <ListScreenShell title="Мои заказы" meta={profile ? `${profile.orders.length}` : undefined}>
        {loading ? <p className={css.empty}>Загружаем заказы…</p> : null}
        {error ? <p className={css.error}>{error}</p> : null}
        {profile?.needsPhone && slug ? (
          <PhoneGate slug={slug} initialName={profile.name} onLinked={setProfile} />
        ) : null}
        {profile && !profile.needsPhone && !profile.orders.length ? (
          <p className={css.empty}>Пока нет заказов. Выберите букет на витрине.</p>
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
  void app
  const published = usePublishedV2()
  const slug = published?.slug
  const { profile, setProfile, error, loading } = useAccountProfile(slug)
  const [dates, setDates] = useState<FlowerMemorableDate[]>([])
  const [recipients, setRecipients] = useState<FlowerClientRecipient[]>([])
  const [editingDate, setEditingDate] = useState<FlowerMemorableDate | null | undefined>(undefined)
  const [editingRecipient, setEditingRecipient] = useState<FlowerClientRecipient | null | undefined>(undefined)
  const [saveError, setSaveError] = useState('')

  useEffect(() => {
    if (!profile) return
    setDates(profile.dates)
    setRecipients(profile.recipients)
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
                <button type="button" className={css.primary} onClick={() => setEditingDate(null)}>Добавить</button>
              </div>
              {!dates.length ? <p className={css.empty}>Пока нет памятных дат</p> : (
                <ul className={css.list}>
                  {dates.map(item => (
                    <li key={item.id} className={css.dateCard}>
                      <strong>{item.title}</strong>
                      <span className={css.meta}>{flowerMemorableDateLabel(item)}</span>
                      {item.forWhom ? <span className={css.meta}>для: {item.forWhom}</span> : null}
                      <div className={css.rowActions}>
                        <button type="button" className={css.linkBtn} onClick={() => setEditingDate(item)}>Изменить</button>
                        <button
                          type="button"
                          className={css.linkBtn}
                          onClick={() => persistDates(dates.filter(entry => entry.id !== item.id))}
                        >
                          Удалить
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={css.section}>
              <div className={css.sectionHead}>
                <h3>Получатели и адреса</h3>
                <button type="button" className={css.secondary} onClick={() => setEditingRecipient(null)}>Добавить</button>
              </div>
              {!recipients.length ? <p className={css.empty}>Сохранённых получателей пока нет</p> : (
                <ul className={css.list}>
                  {recipients.map(item => (
                    <li key={item.id} className={css.recipientCard}>
                      <strong>{item.name}</strong>
                      {item.phone ? <span className={css.meta}>{item.phone}</span> : null}
                      {item.address ? <span className={css.meta}>{item.address}</span> : null}
                      <div className={css.rowActions}>
                        <button type="button" className={css.linkBtn} onClick={() => setEditingRecipient(item)}>Изменить</button>
                        <button
                          type="button"
                          className={css.linkBtn}
                          onClick={() => persistRecipients(recipients.filter(entry => entry.id !== item.id))}
                        >
                          Удалить
                        </button>
                      </div>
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
