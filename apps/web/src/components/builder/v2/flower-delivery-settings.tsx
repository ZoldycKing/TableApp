'use client'
import { useEffect, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { Select } from '@/components/ui/select'
import { TimeField } from '@/components/ui'
import { FLOWER_DELIVERY_DEFAULT, normalizeFlowerDelivery, parseHm, type FlowerDeliveryConfig, type FlowerDeliverySlot } from '@/lib/flower-delivery'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'
import shell from './app-frame.module.css'

const MAX_SLOTS = 20
const WEEK: Array<{ day: number; label: string; title: string }> = [
  { day: 1, label: 'Пн', title: 'Понедельник' },
  { day: 2, label: 'Вт', title: 'Вторник' },
  { day: 3, label: 'Ср', title: 'Среда' },
  { day: 4, label: 'Чт', title: 'Четверг' },
  { day: 5, label: 'Пт', title: 'Пятница' },
  { day: 6, label: 'Сб', title: 'Суббота' },
  { day: 0, label: 'Вс', title: 'Воскресенье' },
]

const slotId = () => `slot_${Math.random().toString(36).slice(2, 8)}`

function SlotCard({ slot, index, count, onPatch, onMove, onRemove }: {
  slot: FlowerDeliverySlot
  index: number
  count: number
  onPatch: (patch: Partial<FlowerDeliverySlot>) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const [label, setLabel] = useState(slot.label)
  const [price, setPrice] = useState(String(slot.price))
  const [max, setMax] = useState(slot.maxOrders == null ? '' : String(slot.maxOrders))
  useEffect(() => { setLabel(slot.label) }, [slot.label])
  useEffect(() => { setPrice(String(slot.price)) }, [slot.price])
  useEffect(() => { setMax(slot.maxOrders == null ? '' : String(slot.maxOrders)) }, [slot.maxOrders])
  const name = `Интервал ${index + 1}`
  const reversed = !slot.express && parseHm(slot.start) != null && parseHm(slot.end) != null && parseHm(slot.end)! <= parseHm(slot.start)!
  const allDays = slot.days.length === 0 || slot.days.length === 7
  return <div className={shell.deliverySlot} role="group" aria-label={name} data-disabled={!slot.enabled || undefined}>
    <div className={shell.deliverySlotHead}>
      <strong>{name}</strong>
      <div className={shell.deliverySlotTools}>
        <button type="button" className={styles.textButton} aria-label={`${name}: выше`} disabled={index === 0} onClick={() => onMove(-1)}><ProtoIcon name="up" /></button>
        <button type="button" className={styles.textButton} aria-label={`${name}: ниже`} disabled={index === count - 1} onClick={() => onMove(1)}><ProtoIcon name="down" /></button>
        <button type="button" className={styles.textButton} aria-label={`${name}: удалить`} disabled={count <= 1} onClick={onRemove}><ProtoIcon name="trash" /></button>
      </div>
    </div>
    <label>Название
      <input aria-label={`${name}: название`} maxLength={80} value={label}
        onChange={event => { setLabel(event.target.value); if (event.target.value.trim()) onPatch({ label: event.target.value }) }}
        onBlur={() => { if (!label.trim()) { const fallback = `${slot.start}–${slot.end}`; setLabel(fallback); onPatch({ label: fallback }) } }} />
    </label>
    <div className={shell.deliveryRow}>
      <TimeField label={`${name}: с`} value={slot.start} onValue={start => onPatch({ start })} />
      <TimeField label={`${name}: до`} value={slot.end} onValue={end => onPatch({ end })} />
    </div>
    {reversed ? <p role="alert" className={ui.dataError}>Конец интервала должен быть позже начала.</p> : null}
    <div className={shell.deliveryRow}>
      <label>Цена, ₽
        <input aria-label={`${name}: цена`} type="number" min="0" max="1000000" step="1" value={price}
          onChange={event => {
            setPrice(event.target.value)
            const value = Number(event.target.value)
            if (event.target.value !== '' && Number.isFinite(value) && value >= 0 && value <= 1_000_000) onPatch({ price: value })
          }} />
      </label>
      <label>Лимит заказов
        <input aria-label={`${name}: лимит заказов`} type="number" min="0" max="10000" step="1" placeholder="Без лимита" value={max}
          onChange={event => {
            const raw = event.target.value
            setMax(raw)
            if (raw === '') { onPatch({ maxOrders: null }); return }
            const value = Number(raw)
            if (Number.isInteger(value) && value >= 0 && value <= 10_000) onPatch({ maxOrders: value })
          }} />
      </label>
    </div>
    <div className={shell.dayChips} role="group" aria-label={`${name}: дни недели`}>
      {WEEK.map(item => {
        const on = allDays || slot.days.includes(item.day)
        return <button key={item.day} type="button" aria-pressed={on} title={item.title} aria-label={`${name}: ${item.title}`}
          onClick={() => {
            const current = allDays ? WEEK.map(week => week.day) : slot.days
            const next = on ? current.filter(day => day !== item.day) : [...current, item.day]
            onPatch({ days: next.length === 7 ? [] : next })
          }}>{item.label}</button>
      })}
    </div>
    <p className={ui.hint}>{allDays ? 'Интервал доступен каждый день.' : slot.days.length ? '' : 'Выберите хотя бы один день.'}</p>
    <label className={shell.deliveryCheck}>
      <input type="checkbox" checked={slot.enabled} onChange={event => onPatch({ enabled: event.target.checked })} />
      Показывать покупателю
    </label>
    <label className={shell.deliveryCheck}>
      <input type="checkbox" checked={Boolean(slot.express)} onChange={event => onPatch({ express: event.target.checked })} />
      Срочная доставка («в течение нескольких часов»)
    </label>
  </div>
}

export function FlowerDeliverySettings({ app, onChange }: { app: AppV2; onChange: (app: AppV2) => void }) {
  const flower = app.flower
  if (!flower) return null
  const config = normalizeFlowerDelivery(flower.delivery)
  const save = (patch: Partial<FlowerDeliveryConfig>) => {
    const next: FlowerDeliveryConfig = { ...config, ...patch }
    onChange({ ...app, flower: { ...flower, delivery: next } })
  }
  const patchSlot = (index: number, patch: Partial<FlowerDeliverySlot>) =>
    save({ slots: config.slots.map((slot, at) => at === index ? { ...slot, ...patch } : slot) })
  const move = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= config.slots.length) return
    const slots = [...config.slots]
    ;[slots[index], slots[target]] = [slots[target]!, slots[index]!]
    save({ slots })
  }
  const [lead, setLead] = useState(String(config.minLeadMinutes))
  useEffect(() => { setLead(String(config.minLeadMinutes)) }, [config.minLeadMinutes])
  const add = () => {
    if (config.slots.length >= MAX_SLOTS) return
    save({ slots: [...config.slots, { id: slotId(), label: '12:00–14:00', start: '12:00', end: '14:00', price: FLOWER_DELIVERY_DEFAULT.slots[0]?.price ?? 0, maxOrders: null, days: [], enabled: true }] })
  }
  return <fieldset className={shell.rulesField} aria-label="Доставка">
    <h3>Доставка</h3>
    <label>Принимать заказы не позднее чем за, минут
      <input aria-label="Принимать заказы не позднее чем за, минут" type="number" min="0" max="10080" step="5" value={lead}
        onChange={event => {
          setLead(event.target.value)
          const value = Number(event.target.value)
          if (event.target.value !== '' && Number.isInteger(value) && value >= 0 && value <= 10_080) save({ minLeadMinutes: value })
        }} />
    </label>
    <p className={ui.hint}>Сегодняшний интервал станет недоступен, когда до его начала останется меньше этого времени.</p>
    <div className={shell.deliveryRow}>
      <TimeField label="Самовывоз с" value={config.pickupStart} onValue={pickupStart => save({ pickupStart })} />
      <TimeField label="Самовывоз до" value={config.pickupEnd} onValue={pickupEnd => save({ pickupEnd })} />
    </div>
    <p className={ui.hint}>Часы, в которые покупатель может забрать заказ в магазине.</p>
    {config.slots.map((slot, index) => <SlotCard key={slot.id} slot={slot} index={index} count={config.slots.length}
      onPatch={patch => patchSlot(index, patch)} onMove={delta => move(index, delta)}
      onRemove={() => save({ slots: config.slots.filter((_, at) => at !== index) })} />)}
    <button type="button" className={styles.secondary} disabled={config.slots.length >= MAX_SLOTS} onClick={add}><ProtoIcon name="plus" />Добавить интервал</button>
    <p className={ui.hint}>{config.slots.length >= MAX_SLOTS ? `Достигнут предел — ${MAX_SLOTS} интервалов.` : 'Хотя бы один интервал должен остаться.'}</p>
  </fieldset>
}
