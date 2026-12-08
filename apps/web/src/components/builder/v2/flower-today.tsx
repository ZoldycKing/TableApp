'use client'

import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { BuilderThemeContext } from '../prototype/theme-context'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { formatRuDate, ruCount } from '@/components/ui'
import { stashFlowerOrdersSlotFilter } from '@/lib/flower-orders-slot-filter'
import {
  dismissFlowerReminderAction,
  loadFlowerClientHolidaysAction,
  repeatFlowerOrderAction,
  type FlowerClientHolidayDto,
} from '@/app/flower-client-actions'
import {
  saveFlowerDayBouquetAction,
  suggestFlowerDayBouquetAction,
} from '@/app/flower-extras-actions'
import {
  loadFlowerTodayAction,
  updatePublishedFlowerOrderStatusAction,
  type FlowerTodayPayload,
} from '@/app/flower-order-actions'
import { flowerDayBouquetBaseFromLines, flowerDayBouquetPrice } from '@/lib/flower-extras-shared'
import { flowerMoney } from '@/lib/flower-money'
import { buildFlowerTodayPayload } from '@/lib/flower-today-payload'
import { flowerTodayDay, flowerTodayNow } from '@/lib/flower-today-shared'
import type { FlowerDayBouquetSuggestLine } from '@/lib/flower-extras'
import { FlowerClientHolidaysBlock } from './flower-clients'
import { FlowerOrderShortageModal } from './flower-orders-board'
import { FlowerStockItemPicker } from './flower-stock-picker'
import { FLOWER_TODAY_TEMPLATE_BLOCKS } from './blocks-panel'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import { ShopQtyStepper } from './shop-storefront'
import { ProtoIcon } from '../prototype/icons'
import proto from '../prototype/prototype.module.css'
import css from './flower-today.module.css'

const DAY_DISCOUNT_CHIPS = [10, 20, 30] as const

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

function TemplatePick({
  id, label, selected, onSelect, children,
}: {
  id: string
  label: string
  selected: boolean
  onSelect?: (id: string) => void
  children: ReactNode
}) {
  return (
    <section
      className={proto.canvasBlock}
      data-kind="collection"
      data-editing="true"
      data-selected={selected || undefined}
    >
      <button
        type="button"
        className={proto.blockPick}
        aria-label={`Выбрать элемент «${label}»`}
        onClick={() => onSelect?.(id)}
      >
        <span title={label}>{label}</span>
      </button>
      {children}
    </section>
  )
}

export function FlowerTodayScreen({
  app,
  builderGuide = false,
  editing = false,
  selectedId = null,
  onSelect,
}: {
  app: AppV2
  /** Builder checklist: empty rows get a next-step hint. */
  builderGuide?: boolean
  editing?: boolean
  selectedId?: string | null
  onSelect?: (id: string) => void
}) {
  const published = usePublishedV2()
  const theme = useContext(BuilderThemeContext)
  const flower = app.flower
  const [kpi, assemble, slots, soon] = FLOWER_TODAY_TEMPLATE_BLOCKS
  const [data, setData] = useState<FlowerTodayPayload>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const [shortages, setShortages] = useState<{ orderId: string; items: { name: string; qty: number; available: number }[] } | null>(null)
  const [holidays, setHolidays] = useState<FlowerClientHolidayDto[]>([])
  const [dayBuilder, setDayBuilder] = useState<{
    seedItemId: string
    name: string
    lines: FlowerDayBouquetSuggestLine[]
    basePrice: number
    discount: number
  } | null>(null)
  const [dayBusy, setDayBusy] = useState(false)
  const [dayError, setDayError] = useState('')
  const [stockPickerOpen, setStockPickerOpen] = useState(false)
  const addFlowerRef = useRef<HTMLButtonElement>(null)

  const today = flowerTodayDay()
  const dayFull = formatRuDate(today) || today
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
    if (published.revision === 'demo' && published.demoBundle) {
      setData(buildFlowerTodayPayload({
        app,
        tables: published.demoBundle.tables,
        rows: published.demoBundle.rows(),
        now: flowerTodayNow(),
      }))
      setHolidays([])
      setLoading(false)
      return
    }
    const [result, holidayResult] = await Promise.all([
      loadFlowerTodayAction(published.slug),
      flower?.clientsTableId ? loadFlowerClientHolidaysAction(published.slug) : Promise.resolve({ ok: true as const, data: [] }),
    ])
    if (result.ok) setData(result.data)
    else setError(result.error)
    if (holidayResult.ok) setHolidays(holidayResult.data)
    setLoading(false)
  }, [published?.slug, published?.revision, published?.demoBundle, flower?.clientsTableId, app])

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

  const openDayBouquet = async (seedItemId: string) => {
    if (!published?.slug) return
    setDayError('')
    setDayBusy(true)
    const result = await suggestFlowerDayBouquetAction(published.slug, seedItemId)
    setDayBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setStockPickerOpen(false)
    setDayBuilder({
      seedItemId,
      name: result.name,
      lines: result.lines,
      basePrice: result.basePrice,
      discount: result.discount,
    })
  }

  const saveDayBouquet = async () => {
    if (!published?.slug || !dayBuilder) return
    setDayBusy(true)
    setDayError('')
    const result = await saveFlowerDayBouquetAction(published.slug, {
      name: dayBuilder.name,
      lines: dayBuilder.lines,
      discountPercent: dayBuilder.discount,
      basePrice: dayBuilder.basePrice,
    })
    setDayBusy(false)
    if (!result.ok) {
      setDayError(result.error)
      return
    }
    setStockPickerOpen(false)
    setDayBuilder(null)
    published.refresh('Букет дня сохранён')
    void reload()
  }

  const assembleBody = (
    <section className={css.section} aria-labelledby="flower-assemble-heading">
      <h2 id="flower-assemble-heading">Собрать в ближайшие 2 часа</h2>
      {!data.assembleSoon.length ? (
        <p className={css.empty}>
          Нет срочных заказов на сборку.
          {builderGuide ? <span className={css.emptyHint}> Добавьте заказы в разделе «Данные» или на экране «Заказы».</span> : null}
        </p>
      ) : (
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
  )

  const slotsBody = (
    <section className={css.section} aria-labelledby="flower-slots-heading">
      <h2 id="flower-slots-heading">Доставки по часам</h2>
      {!data.slots.length ? (
        <p className={css.empty}>
          Интервалы доставки не настроены.
          {builderGuide ? <span className={css.emptyHint}> Откройте экран «Доставка» и задайте интервалы.</span> : null}
        </p>
      ) : (
        <ul className={css.slotGrid}>
          {data.slots.map(slot => {
            const countLabel = slot.max != null
              ? `${slot.count} из ${slot.max} заказов`
              : slot.count <= 0
                ? 'Нет заказов'
                : ruCount(slot.count, 'заказ', 'заказа', 'заказов')
            const openOrders = () => {
              if (!published || !flower?.ordersScreenId) return
              stashFlowerOrdersSlotFilter(slot.label)
              published.navigate(flower.ordersScreenId)
            }
            return (
              <li key={slot.label} className={css.slotRow} data-current={slot.current || undefined}>
                <span className={css.slotLabel}>{slot.label}</span>
                <button
                  type="button"
                  className={css.slotCount}
                  onClick={openOrders}
                  disabled={!published || !flower?.ordersScreenId}
                >
                  {countLabel}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )

  const soonBody = (
    <section className={css.section} aria-labelledby="flower-soon-heading">
      <h2 id="flower-soon-heading">Скоро продать</h2>
      {!data.soonSell.length ? (
        <p className={css.empty}>
          Нет позиций со статусом «Скоро продать».
          {builderGuide ? <span className={css.emptyHint}> Отметьте позиции на складе или в «Товарах».</span> : null}
        </p>
      ) : (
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
                  className={css.soonBouquet}
                  disabled={!published || dayBusy}
                  aria-label="В букет дня"
                  title="В букет дня"
                  onClick={() => void openDayBouquet(item.id)}
                >
                  <span className={css.soonBouquetLabel}>В букет дня</span>
                  <span className={css.soonBouquetIcon} aria-hidden>
                    <ProtoIcon name="flower2" size={18} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )

  return (
    <div className={css.root} data-flower-today data-editing={editing || undefined}>
      <ListScreenShell
        title={`Сегодня, ${dayLabel}`}
        metricLayout="cards"
        metrics={[
          { key: 'revenue', caption: 'Выручка', value: data.revenueLabel },
          { key: 'checks', caption: 'Чеки', value: data.orderCount },
          { key: 'progress', caption: 'В работе', value: data.inProgress },
        ]}
        wrapMetrics={editing
          ? node => (
              <TemplatePick id={kpi.id} label={kpi.name} selected={selectedId === kpi.id} onSelect={onSelect}>
                {node}
              </TemplatePick>
            )
          : undefined}
        footer={error ? <p role="alert" className={css.error}>{error}</p> : loading ? <p className={css.status}>Загружаем…</p> : null}
      >
        {editing ? (
          <TemplatePick id={assemble.id} label={assemble.name} selected={selectedId === assemble.id} onSelect={onSelect}>
            {assembleBody}
          </TemplatePick>
        ) : assembleBody}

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

        {editing ? (
          <TemplatePick id={slots.id} label={slots.name} selected={selectedId === slots.id} onSelect={onSelect}>
            {slotsBody}
          </TemplatePick>
        ) : slotsBody}

        {editing ? (
          <TemplatePick id={soon.id} label={soon.name} selected={selectedId === soon.id} onSelect={onSelect}>
            {soonBody}
          </TemplatePick>
        ) : soonBody}
      </ListScreenShell>

      {shortages ? (
        <FlowerOrderShortageModal
          shortages={shortages.items}
          pending={Boolean(busyId)}
          onCancel={() => setShortages(null)}
          onForce={() => void startAssembly(shortages.orderId, true)}
        />
      ) : null}

      {dayBuilder && typeof document !== 'undefined' ? createPortal(
        <div
          className={`${css.modalBackdrop} ${theme?.className ?? ''}`}
          role="presentation"
          data-flower-day-bouquet
          data-scheme={theme?.scheme}
          data-brand-scope={theme?.brandScope ? '' : undefined}
          data-flower-app={flower ? '' : undefined}
          style={theme?.style}
          onClick={event => {
            if (event.target === event.currentTarget && !dayBusy && !stockPickerOpen) {
              setDayBuilder(null)
            }
          }}
        >
          <div className={css.modal} role="dialog" aria-modal="true" aria-labelledby="flower-day-bouquet-title">
            <div className={css.modalScroll}>
              <h2 id="flower-day-bouquet-title">Букет дня</h2>
              <label className={css.field}>
                <span>Название</span>
                <input
                  value={dayBuilder.name}
                  onChange={event => setDayBuilder({ ...dayBuilder, name: event.target.value })}
                  maxLength={80}
                />
              </label>
              <div className={css.field}>
                <span>Состав</span>
                {dayBuilder.lines.length > 0 && dayBuilder.lines.every(line => line.soon) ? (
                  <p className={css.oldBatchNote}>Все позиции — старая партия</p>
                ) : null}
                <ul className={css.dayLines}>
                  {dayBuilder.lines.map(line => {
                    const allSoon = dayBuilder.lines.every(entry => entry.soon)
                    const showOldBadge = Boolean(line.soon) && !allSoon
                    return (
                      <li key={line.itemId}>
                        <div className={css.dayLineCopy}>
                          <strong>
                            <span className={css.dayLineName}>{line.name}</span>
                            {showOldBadge ? <em className={css.oldBatchBadge}>старая партия</em> : null}
                          </strong>
                          <small>остаток {line.stock}</small>
                        </div>
                        <div className={css.dayLineControls}>
                          <ShopQtyStepper
                            name={line.name || 'Позиция'}
                            qty={line.qty}
                            max={Math.max(1, line.stock)}
                            onChange={qty => {
                              const lines = dayBuilder.lines.map(entry => (
                                entry.itemId === line.itemId
                                  ? { ...entry, qty: Math.min(entry.stock, Math.max(1, qty)) }
                                  : entry
                              ))
                              setDayBuilder({
                                ...dayBuilder,
                                lines,
                                basePrice: flowerDayBouquetBaseFromLines(lines),
                              })
                            }}
                          />
                          <button
                            type="button"
                            className={css.dayRemove}
                            aria-label={`Убрать ${line.name}`}
                            disabled={dayBusy || dayBuilder.lines.length <= 1}
                            onClick={() => {
                              const lines = dayBuilder.lines.filter(entry => entry.itemId !== line.itemId)
                              if (!lines.length) return
                              setDayBuilder({
                                ...dayBuilder,
                                lines,
                                basePrice: flowerDayBouquetBaseFromLines(lines),
                              })
                            }}
                          >
                            <ProtoIcon name="trash" size={16} />
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
                <button
                  ref={addFlowerRef}
                  type="button"
                  className={css.addFlower}
                  disabled={dayBusy}
                  aria-expanded={stockPickerOpen}
                  aria-haspopup="listbox"
                  onClick={() => setStockPickerOpen(open => !open)}
                >
                  <ProtoIcon name="plus" size={16} />
                  Добавить цветок
                </button>
              </div>
              <div className={css.field}>
                <span>Скидка</span>
                <div className={css.discountRow}>
                  <label className={css.discountField}>
                    <input
                      inputMode="numeric"
                      value={String(dayBuilder.discount)}
                      onChange={event => {
                        const next = Number(event.target.value.replace(/[^\d]/g, ''))
                        setDayBuilder({
                          ...dayBuilder,
                          discount: Number.isFinite(next) ? Math.min(90, Math.max(0, next)) : 0,
                        })
                      }}
                      aria-label="Скидка в процентах"
                    />
                    <em>%</em>
                  </label>
                  <div className={css.discountChips} role="group" aria-label="Быстрая скидка">
                    {DAY_DISCOUNT_CHIPS.map(value => (
                      <button
                        key={value}
                        type="button"
                        data-active={dayBuilder.discount === value || undefined}
                        onClick={() => setDayBuilder({ ...dayBuilder, discount: value })}
                      >
                        {value}%
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {dayError ? <p className={css.error} role="alert">{dayError}</p> : null}
            </div>
            <div className={css.modalSticky}>
              <p className={css.dayPrice}>
                <s>{flowerMoney(dayBuilder.basePrice)}</s>
                <strong>{flowerMoney(flowerDayBouquetPrice(dayBuilder.basePrice, dayBuilder.discount))}</strong>
                <em className={css.todayOnlyChip}>только сегодня</em>
              </p>
              <div className={css.modalActions}>
                <button
                  type="button"
                  disabled={dayBusy}
                  onClick={() => { setStockPickerOpen(false); setDayBuilder(null) }}
                >
                  Отмена
                </button>
                <button
                  type="button"
                  className={css.primary}
                  disabled={dayBusy || !dayBuilder.lines.length}
                  onClick={() => void saveDayBouquet()}
                >
                  {dayBusy ? 'Сохраняем…' : 'Сохранить букет дня'}
                </button>
              </div>
            </div>
          </div>
          <FlowerStockItemPicker
            open={stockPickerOpen}
            anchorRef={addFlowerRef}
            title="Добавить цветок"
            composed={dayBuilder.lines.map(line => ({
              itemId: line.itemId,
              qty: line.qty,
              stock: line.stock,
            }))}
            onClose={() => setStockPickerOpen(false)}
            onPick={item => {
              if (dayBuilder.lines.some(line => line.itemId === item.id)) return
              const lines: FlowerDayBouquetSuggestLine[] = [
                ...dayBuilder.lines,
                {
                  itemId: item.id,
                  name: item.name,
                  qty: 1,
                  cost: item.cost,
                  retail: item.retail,
                  stock: item.stock,
                  ageDays: item.ageDays,
                  soon: item.soon,
                },
              ]
              setDayBuilder({
                ...dayBuilder,
                lines,
                basePrice: flowerDayBouquetBaseFromLines(lines),
              })
            }}
            onQtyChange={(itemId, qty) => {
              const lines = dayBuilder.lines.map(entry => (
                entry.itemId === itemId
                  ? { ...entry, qty: Math.min(entry.stock, Math.max(1, qty)) }
                  : entry
              ))
              setDayBuilder({
                ...dayBuilder,
                lines,
                basePrice: flowerDayBouquetBaseFromLines(lines),
              })
            }}
          />
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
