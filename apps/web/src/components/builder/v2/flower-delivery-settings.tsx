'use client'
import { useEffect, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { Select } from '@/components/ui/select'
import { Switch, TimeField } from '@/components/ui'
import { FLOWER_DELIVERY_DEFAULT, normalizeFlowerDelivery, parseHm, type FlowerDeliveryConfig, type FlowerDeliverySlot } from '@/lib/flower-delivery'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'
import shell from './app-frame.module.css'
import fields from './flower-delivery.module.css'
import { DayToggles, NumberInput } from './flower-delivery-fields'

const MAX_SLOTS = 20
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
  useEffect(() => { setLabel(slot.label) }, [slot.label])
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
      <TimeField label="С" value={slot.start} onValue={start => onPatch({ start })} />
      <TimeField label="До" value={slot.end} onValue={end => onPatch({ end })} />
    </div>
    {reversed ? <p role="alert" className={ui.dataError}>Конец интервала должен быть позже начала.</p> : null}
    <div className={shell.deliveryRow}>
      <div className={fields.field}>
        <span className={fields.fieldLabel}>Цена, ₽</span>
        <NumberInput label={`${name}: цена`} value={slot.price} max={1_000_000} onValue={value => onPatch({ price: value ?? 0 })} />
      </div>
      <div className={fields.field}>
        <span className={fields.fieldLabel}>Лимит заказов</span>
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
    <div className={fields.field}>
      <span className={fields.fieldLabel}>Дни</span>
      <DayToggles label={`${name}: дни недели`} days={slot.days} onChange={days => onPatch({ days })} />
    </div>
    <p className={ui.hint}>{allDays ? 'Интервал доступен каждый день.' : slot.days.length ? '' : 'Выберите хотя бы один день.'}</p>
    <div className={shell.deliveryRow}>
      <Switch label="Вкл" checked={slot.enabled} onChecked={enabled => onPatch({ enabled })} />
      <Switch label="Срочно" checked={Boolean(slot.express)} onChecked={express => onPatch({ express })} />
    </div>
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
  const add = () => {
    if (config.slots.length >= MAX_SLOTS) return
    save({ slots: [...config.slots, { id: slotId(), label: '12:00–14:00', start: '12:00', end: '14:00', price: FLOWER_DELIVERY_DEFAULT.slots[0]?.price ?? 0, maxOrders: null, days: [], enabled: true }] })
  }
  return <fieldset className={shell.rulesField} aria-label="Доставка">
    <h3>Доставка</h3>
    <div className={fields.field}>
      <span className={fields.fieldLabel}>Принимать заказы не позднее чем за, минут</span>
      <NumberInput label="Принимать заказы не позднее чем за, минут" value={config.minLeadMinutes} max={10_080} onValue={value => save({ minLeadMinutes: value ?? 0 })} />
    </div>
    <p className={ui.hint}>Сегодняшний интервал станет недоступен, когда до его начала останется меньше этого времени.</p>
    <div className={shell.deliveryRow}>
      <TimeField label="Самовывоз: с" value={config.pickupStart} onValue={pickupStart => save({ pickupStart })} />
      <TimeField label="Самовывоз: до" value={config.pickupEnd} onValue={pickupEnd => save({ pickupEnd })} />
    </div>
    <p className={ui.hint}>Часы, в которые покупатель может забрать заказ в магазине.</p>
    {config.slots.map((slot, index) => <SlotCard key={slot.id} slot={slot} index={index} count={config.slots.length}
      onPatch={patch => patchSlot(index, patch)} onMove={delta => move(index, delta)}
      onRemove={() => save({ slots: config.slots.filter((_, at) => at !== index) })} />)}
    <button type="button" className={styles.secondary} disabled={config.slots.length >= MAX_SLOTS} onClick={add}><ProtoIcon name="plus" />Добавить интервал</button>
    <p className={ui.hint}>{config.slots.length >= MAX_SLOTS ? `Достигнут предел — ${MAX_SLOTS} интервалов.` : 'Хотя бы один интервал должен остаться.'}</p>
  </fieldset>
}
