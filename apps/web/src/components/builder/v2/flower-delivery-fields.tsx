'use client'
import { useEffect, useState } from 'react'
import css from './flower-delivery.module.css'

export const FLOWER_WEEK: Array<{ day: number; label: string; title: string }> = [
  { day: 1, label: 'Пн', title: 'Понедельник' },
  { day: 2, label: 'Вт', title: 'Вторник' },
  { day: 3, label: 'Ср', title: 'Среда' },
  { day: 4, label: 'Чт', title: 'Четверг' },
  { day: 5, label: 'Пт', title: 'Пятница' },
  { day: 6, label: 'Сб', title: 'Суббота' },
  { day: 0, label: 'Вс', title: 'Воскресенье' },
]

/** Mon–Sun toggles on one line. An empty list means every day. */
export function DayToggles({ days, onChange, label }: { days: number[]; onChange: (days: number[]) => void; label: string }) {
  const all = days.length === 0 || days.length === 7
  return <div className={css.days} role="group" aria-label={label}>
    {FLOWER_WEEK.map(item => {
      const on = all || days.includes(item.day)
      return <button key={item.day} type="button" aria-pressed={on} title={item.title} aria-label={`${label}: ${item.title}`}
        onClick={() => {
          const current = all ? FLOWER_WEEK.map(week => week.day) : days
          const next = on ? current.filter(day => day !== item.day) : [...current, item.day]
          onChange(next.length === 7 ? [] : next)
        }}>{item.label}</button>
    })}
  </div>
}

/** Plain text field with a numeric keypad: no native spinner arrows. */
export function NumberInput({ label, value, onValue, max, allowEmpty = false, placeholder, suffix, step, className }: {
  label: string
  value: number | null
  onValue: (value: number | null) => void
  max: number
  allowEmpty?: boolean
  placeholder?: string
  suffix?: string
  /** Adds − / + buttons. */
  step?: number
  className?: string
}) {
  const [text, setText] = useState(value == null ? '' : String(value))
  useEffect(() => { setText(value == null ? '' : String(value)) }, [value])
  const apply = (next: number) => onValue(Math.min(max, Math.max(0, Math.round(next))))
  const input = <input className={css.number} type="text" inputMode="numeric" autoComplete="off" aria-label={label} placeholder={placeholder} value={text}
    onChange={event => {
      const raw = event.target.value.replace(/[^\d]/g, '').slice(0, String(max).length)
      setText(raw)
      if (raw === '') { if (allowEmpty) onValue(null); return }
      const next = Number(raw)
      if (next <= max) onValue(next)
    }}
    onBlur={() => { if (text === '' && !allowEmpty) setText(String(value ?? 0)) }} />
  if (!step) {
    return <span className={`${css.numberWrap} ${className ?? ''}`} data-suffix={suffix ? true : undefined}>
      {input}{suffix ? <span className={css.suffix}>{suffix}</span> : null}
    </span>
  }
  return <span className={`${css.stepper} ${className ?? ''}`}>
    <button type="button" aria-label={`${label}: меньше`} disabled={(value ?? 0) <= 0} onClick={() => apply((value ?? 0) - step)}>−</button>
    {input}
    <button type="button" aria-label={`${label}: больше`} disabled={(value ?? 0) >= max} onClick={() => apply((value ?? 0) + step)}>+</button>
  </span>
}
