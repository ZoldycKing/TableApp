'use client'

import { useCallback, useEffect, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { formatRuDate, ruCount } from '@/components/ui'
import {
  dismissFlowerReminderAction,
  loadFlowerClientHolidaysAction,
  repeatFlowerOrderAction,
  type FlowerClientHolidayDto,
} from '@/app/flower-client-actions'
import {
  loadFlowerTodayAction,
  updatePublishedFlowerOrderStatusAction,
  type FlowerTodayPayload,
} from '@/app/flower-order-actions'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { FlowerClientHolidaysBlock } from './flower-clients'
import { FlowerOrderShortageModal } from './flower-orders-board'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-today.module.css'

const EMPTY: FlowerTodayPayload = {
  revenue: 0,
  revenueLabel: '0 ₽',
  orderCount: 0,
  inProgress: 0,
  assembleSoon: [],
  slots: [],
  soonSell: [],
  orders: [],
}

export function FlowerTodayScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const flower = app.flower
  const [data, setData] = useState<FlowerTodayPayload>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [shortages, setShortages] = useState<{ orderId: string; items: { name: string; qty: number; available: number }[] } | null>(null)
  const [holidays, setHolidays] = useState<FlowerClientHolidayDto[]>([])

  const dayFull = formatRuDate(FLOWER_TODAY_DAY) || '03.12.2026'
  const dayLabel = dayFull.slice(0, 5)

  const reload = useCallback(async () => {
    if (!published?.slug) {
      setLoading(false)
      setError('')
      setData(EMPTY)
      setHolidays([])
      return
    }
    setLoading(true)
    setError('')
    const [result, holidayResult] = await Promise.all([
      loadFlowerTodayAction(published.slug),
      flower?.clientsTableId ? loadFlowerClientHolidaysAction(published.slug) : Promise.resolve({ ok: true as const, data: [] }),
    ])
    if (result.ok) setData(result.data)
    else setError(result.error)
    if (holidayResult.ok) setHolidays(holidayResult.data)
    setLoading(false)
  }, [published?.slug, flower?.clientsTableId])

  useEffect(() => { void reload() }, [reload, published?.revision, published?.dataVersion])

  const startAssembly = async (orderId: string, force = false) => {
    if (!published?.slug || busyId) return
    setBusyId(orderId)
    const result = await updatePublishedFlowerOrderStatusAction(published.slug, { orderId, next: 'collecting', forceShortfall: force })
    setBusyId('')
    if (result.ok) {
      setShortages(null)
      published.refresh('Сборка начата')
      void reload()
      return
    }
    if (result.shortages?.length) {
      setShortages({ orderId, items: result.shortages })
      return
    }
    setError(result.error)
  }

  const openItem = (id: string) => {
    const screenId = flower?.catalogProductScreenId || flower?.itemScreenId
    if (!published || !screenId) return
    published.navigate(screenId, id)
  }

  return (
    <div className={css.root} data-flower-today>
      <ListScreenShell
        title={`Сегодня, ${dayLabel}`}
        footer={error ? <p role="alert" className={css.error}>{error}</p> : loading ? <p className={css.status}>Загружаем…</p> : null}
      >
        <div className={css.kpis} aria-label="Показатели на сегодня">
          <span className={css.kpi}><small>Выручка</small><strong>{data.revenueLabel}</strong></span>
          <span className={css.kpi}><small>Заказы</small><strong>{ruCount(data.orderCount, 'заказ', 'заказа', 'заказов')}</strong></span>
          <span className={css.kpi}><small>В работе</small><strong>{data.inProgress}</strong></span>
        </div>

        <section className={css.section} aria-labelledby="flower-assemble-heading">
          <h2 id="flower-assemble-heading">Собрать в ближайшие 2 часа</h2>
          {!data.assembleSoon.length ? <p className={css.empty}>Нет срочных заказов на сборку.</p> : (
            <ul className={css.rowList}>
              {data.assembleSoon.map(item => (
                <li key={item.id} className={`${css.row} ${css.assembleRow}`}>
                  <div className={css.assembleCopy}>
                    <strong>{item.number}</strong>
                    <span className={css.meta}>
                      {[item.composition, item.recipient].filter(Boolean).join(' · ') || item.slot || 'Без состава'}
                    </span>
                  </div>
                  <span className={css.countdown} data-overdue={item.overdue || undefined}>{item.countdown}</span>
                  <button
                    type="button"
                    className={css.action}
                    disabled={!published || Boolean(busyId)}
                    onClick={() => void startAssembly(item.id)}
                  >
                    {busyId === item.id ? '…' : 'Начать сборку'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {holidays.length ? (
          <FlowerClientHolidaysBlock
            holidays={holidays}
            onOpenClient={id => {
              if (!published || !flower?.clientsScreenId) return
              published.navigate(flower.clientsScreenId, id)
            }}
            onRepeat={item => {
              if (!published?.slug) return
              if (item.lastOrderId) {
                void repeatFlowerOrderAction(published.slug, item.lastOrderId).then(result => {
                  if (result.ok) published.refresh('Заказ создан')
                })
                return
              }
              if (flower?.clientsScreenId) published.navigate(flower.clientsScreenId, item.clientId)
            }}
            onDismiss={item => {
              if (!published?.slug) return
              void dismissFlowerReminderAction(published.slug, {
                clientId: item.clientId,
                dateId: item.dateId,
                year: item.year,
              }).then(result => {
                if (result.ok) void reload()
              })
            }}
          />
        ) : null}

        <section className={css.section} aria-labelledby="flower-slots-heading">
          <h2 id="flower-slots-heading">Доставки по часам</h2>
          {!data.slots.length ? <p className={css.empty}>Интервалы доставки не настроены.</p> : (
            <ul className={css.slotGrid}>
              {data.slots.map(slot => {
                const ratio = slot.max != null && slot.max > 0 ? Math.min(1, slot.count / slot.max) : slot.count > 0 ? 1 : 0
                const full = slot.max != null && slot.count >= slot.max
                return (
                  <li key={slot.label} className={css.slotRow} data-current={slot.current || undefined}>
                    <span className={css.slotLabel}>{slot.label}</span>
                    <span className={css.slotCount}>
                      {slot.max != null ? `${slot.count} из ${slot.max}` : slot.count}
                    </span>
                    <div className={css.bar} data-full={full || undefined} aria-hidden>
                      <span style={{ width: `${Math.round(ratio * 100)}%` }} />
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className={css.section} aria-labelledby="flower-soon-heading">
          <h2 id="flower-soon-heading">Скоро продать</h2>
          {!data.soonSell.length ? <p className={css.empty}>Нет позиций со статусом «Скоро продать».</p> : (
            <>
              <div className={css.soonHead} aria-hidden>
                <span>Позиция</span>
                <span>Остаток</span>
                <span>На складе</span>
                <span />
              </div>
              <ul className={css.rowList}>
                {data.soonSell.map(item => (
                  <li key={item.id} className={`${css.row} ${css.soonRow}`} data-warn={item.daysHeld >= 7 || undefined}>
                    <button type="button" className={css.soonName} onClick={() => openItem(item.id)}>{item.name || '—'}</button>
                    <span className={css.soonQty}>{item.qty} шт.</span>
                    <span className={css.soonDays}>{ruCount(item.daysHeld, 'день', 'дня', 'дней')}</span>
                    <button
                      type="button"
                      className={css.ghost}
                      disabled
                      title="Скоро"
                      aria-label="В букет дня — скоро"
                    >
                      В букет дня
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </ListScreenShell>

      {shortages ? (
        <FlowerOrderShortageModal
          shortages={shortages.items}
          pending={Boolean(busyId)}
          onCancel={() => setShortages(null)}
          onForce={() => void startAssembly(shortages.orderId, true)}
        />
      ) : null}
    </div>
  )
}
