'use client'
import { useEffect, useMemo, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { Switch, TimeField } from '@/components/ui'
import {
  FLOWER_DELIVERY_DEFAULT,
  flowerDeliveryError,
  normalizeFlowerDelivery,
  type FlowerDeliveryConfig,
  type FlowerDeliverySlot,
} from '@/lib/flower-delivery'
import { ProtoIcon } from '../prototype/icons'
import { DayToggles, NumberInput } from './flower-delivery-fields'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import css from './flower-delivery.module.css'

const MAX_SLOTS = 20
const slotId = () => `slot_${Math.random().toString(36).slice(2, 8)}`
const autoLabel = (slot: Pick<FlowerDeliverySlot, 'start' | 'end'>) => `${slot.start}–${slot.end}`

function SlotRow({ slot, index, count, onPatch, onMove, onRemove }: {
  slot: FlowerDeliverySlot
  index: number
  count: number
  onPatch: (patch: Partial<FlowerDeliverySlot>) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const name = `Интервал ${index + 1}`
  const [label, setLabel] = useState(slot.label)
  useEffect(() => { setLabel(slot.label) }, [slot.label])
  const patchTime = (key: 'start' | 'end', value: string) => {
    const follows = !slot.express && (!slot.label.trim() || slot.label === autoLabel(slot))
    const next = { ...slot, [key]: value }
    onPatch({ [key]: value, ...(follows ? { label: autoLabel(next) } : {}) })
  }
  return <li className={css.row} role="group" aria-label={name} data-off={!slot.enabled || undefined}>
    <div className={css.cell} data-area="name">
      <span className={css.mobileLabel}>Название{slot.express ? <span className={css.tag}>Срочно</span> : null}</span>
      <input className={css.text} aria-label={`${name}: название`} maxLength={80} value={label}
        onChange={event => { setLabel(event.target.value); if (event.target.value.trim()) onPatch({ label: event.target.value }) }}
        onBlur={() => { if (!label.trim()) { const fallback = autoLabel(slot); setLabel(fallback); onPatch({ label: fallback }) } }} />
    </div>
    <div className={css.cell} data-area="from">
      <span className={css.mobileLabel}>С</span>
      <TimeField label={`${name}: с`} labelHidden value={slot.start} onValue={value => patchTime('start', value)} />
    </div>
    <div className={css.cell} data-area="to">
      <span className={css.mobileLabel}>До</span>
      <TimeField label={`${name}: до`} labelHidden value={slot.end} onValue={value => patchTime('end', value)} />
    </div>
    <div className={css.cell} data-area="price">
      <span className={css.mobileLabel}>Цена</span>
      <NumberInput label={`${name}: цена`} value={slot.price} max={1_000_000} suffix="₽" onValue={value => onPatch({ price: value ?? 0 })} />
    </div>
    <div className={css.cell} data-area="limit">
      <span className={css.mobileLabel}>Лимит заказов</span>
      <div className={css.limitControl}>
        <Switch
          label="Ограничить число заказов в интервале"
          checked={slot.maxOrders != null}
          onChecked={on => onPatch({ maxOrders: on ? Math.max(1, slot.maxOrders ?? 10) : null })}
        />
        {slot.maxOrders != null ? (
          <NumberInput
            label={`${name}: максимум заказов`}
            value={slot.maxOrders}
            max={10_000}
            placeholder="10"
            onValue={value => onPatch({ maxOrders: value == null ? 10 : Math.max(1, value) })}
          />
        ) : null}
      </div>
    </div>
    <div className={css.cell} data-area="days">
      <span className={css.mobileLabel}>Дни</span>
      <DayToggles label={`${name}: дни недели`} days={slot.days} onChange={days => onPatch({ days })} />
    </div>
    <div className={css.cell} data-area="on">
      <span className={css.mobileLabel}>Вкл</span>
      <Switch label={`${name}: показывать покупателю`} labelHidden checked={slot.enabled} onChecked={enabled => onPatch({ enabled })} />
    </div>
    <div className={css.cell} data-area="tools">
      <span className={css.tools}>
        <button type="button" aria-label={`${name}: выше`} title="Выше" disabled={index === 0} onClick={() => onMove(-1)}><ProtoIcon name="up" /></button>
        <button type="button" aria-label={`${name}: ниже`} title="Ниже" disabled={index === count - 1} onClick={() => onMove(1)}><ProtoIcon name="down" /></button>
        <button type="button" aria-label={`${name}: удалить`} title="Удалить" disabled={count <= 1} onClick={onRemove}><ProtoIcon name="trash" /></button>
      </span>
    </div>
  </li>
}

/** Owner «Доставка»: delivery slots, lead time and pickup hours edited inside the running app. */
export function FlowerDeliveryEditor({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const stored = useMemo(() => normalizeFlowerDelivery(app.flower?.delivery), [app.flower?.delivery])
  const storedKey = JSON.stringify(stored)
  const [config, setConfig] = useState<FlowerDeliveryConfig>(stored)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => { setConfig(stored); setError('') }, [storedKey])
  const dirty = JSON.stringify(config) !== storedKey
  const problem = flowerDeliveryError(config)
  const save = (patch: Partial<FlowerDeliveryConfig>) => { setConfig(value => ({ ...value, ...patch })); setError(''); setNotice('') }
  const patchSlot = (index: number, patch: Partial<FlowerDeliverySlot>) =>
    save({ slots: config.slots.map((slot, at) => at === index ? { ...slot, ...patch } : slot) })
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= config.slots.length) return
    const slots = [...config.slots]
    ;[slots[index], slots[target]] = [slots[target]!, slots[index]!]
    save({ slots })
  }
  const add = () => {
    if (config.slots.length >= MAX_SLOTS) return
    const last = config.slots[config.slots.length - 1]
    const start = last && !last.express ? last.end : '12:00'
    const [h = '12', m = '00'] = start.split(':')
    const end = `${String(Math.min(23, Number(h) + 2)).padStart(2, '0')}:${m}`
    save({ slots: [...config.slots, { id: slotId(), label: `${start}–${end}`, start, end, price: FLOWER_DELIVERY_DEFAULT.slots[0]?.price ?? 0, maxOrders: null, days: [], enabled: true }] })
  }
  const submit = async () => {
    if (!published || pending || problem) return
    setPending(true); setError(''); setNotice('')
    try {
      const actions = await import('@/app/flower-delivery-actions')
      const result = await actions.savePublishedFlowerDeliveryAction(published.slug, config)
      if (result.ok) { setNotice('Настройки доставки сохранены'); published.refresh('Настройки доставки сохранены.') }
      else setError(result.error)
    } catch { setError('Не удалось сохранить. Повторите попытку.') }
    finally { setPending(false) }
  }
  const saveDisabled = !published || !dirty || pending || Boolean(problem)
  const status = error ? <p role="alert" className={css.error}>{error}</p>
    : dirty && problem ? <p role="alert" className={css.error}>{problem}</p>
    : !published ? <span className={css.status}>В предпросмотре конструктора настройки не сохраняются.</span>
    : notice ? <span className={css.status} role="status">{notice}</span>
    : dirty ? <span className={css.status}>Есть несохранённые изменения</span>
    : null

  return <div className={css.editor} data-flower-delivery-editor>
    <ListScreenShell hideHeader footer={status}>
      <div className={css.compactHead}>
        <div className={css.compactCopy}>
          <h2 className={css.compactTitle}>Доставка</h2>
          <p className={css.compactMeta}>Интервалы при оформлении заказа</p>
        </div>
        <button type="button" className={css.save} disabled={saveDisabled} onClick={() => void submit()}>{pending ? 'Сохраняем…' : 'Сохранить'}</button>
      </div>
      <div className={css.card}>
        <h3>Приём заказов</h3>
        <div className={css.acceptRow}>
          <label className={css.field}>
            <span className={css.fieldLabel}>Не позже чем за</span>
            <span className={css.lead}>
              <NumberInput label="Принимать заказ не позже чем за, минут" value={config.minLeadMinutes} max={10_080} onValue={value => save({ minLeadMinutes: value ?? 0 })} />
              <span className={css.unit}>мин</span>
            </span>
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>Самовывоз с</span>
            <TimeField label="Самовывоз с" labelHidden value={config.pickupStart} onValue={pickupStart => save({ pickupStart })} />
          </label>
          <label className={css.field}>
            <span className={css.fieldLabel}>до</span>
            <TimeField label="Самовывоз до" labelHidden value={config.pickupEnd} onValue={pickupEnd => save({ pickupEnd })} />
          </label>
        </div>
        <p className={css.hint}>Сегодняшний интервал закрывается, когда до его начала остаётся меньше этого времени.</p>
      </div>
      <div className={css.card}>
        <h3>Интервалы доставки</h3>
        <div className={css.slotTable}>
          <div className={css.row} data-head aria-hidden>
            <span className={css.cell} data-area="name">Название</span>
            <span className={css.cell} data-area="from">С</span>
            <span className={css.cell} data-area="to">До</span>
            <span className={css.cell} data-area="price">Цена</span>
            <span className={css.cell} data-area="limit">Лимит заказов</span>
            <span className={css.cell} data-area="days">Дни</span>
            <span className={css.cell} data-area="on">Вкл</span>
            <span className={css.cell} data-area="tools" />
          </div>
          <ul className={css.table} aria-label="Интервалы доставки">
            {config.slots.map((slot, index) => <SlotRow key={slot.id} slot={slot} index={index} count={config.slots.length}
              onPatch={patch => patchSlot(index, patch)} onMove={delta => move(index, delta)}
              onRemove={() => save({ slots: config.slots.filter((_, at) => at !== index) })} />)}
          </ul>
        </div>
        <div className={css.actions}>
          <button type="button" className={css.add} disabled={config.slots.length >= MAX_SLOTS} onClick={add}><ProtoIcon name="plus" />Добавить интервал</button>
          <span className={css.hint}>{config.slots.length >= MAX_SLOTS ? `Достигнут предел — ${MAX_SLOTS} интервалов.` : 'Лимит заказов выключен по умолчанию — включайте только если нужно ограничить интервал.'}</span>
        </div>
      </div>
    </ListScreenShell>
  </div>
}
