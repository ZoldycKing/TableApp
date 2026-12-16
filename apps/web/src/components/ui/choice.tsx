'use client'

import { IconCheck } from '@tabler/icons-react'
import css from './ui.module.css'

export function Checkbox({
  checked, onChecked, label, disabled = false, labelHidden = false, demoFocus = false, align = 'center',
}: {
  checked: boolean
  onChecked: (checked: boolean) => void
  label: string
  disabled?: boolean
  /** Keep the name for assistive tech without printing it beside the box. */
  labelHidden?: boolean
  /** Static focus ring for /design-kit demos (does not steal real focus). */
  demoFocus?: boolean
  /** `start` — длинный текст: квадрат у первой строки, подпись слева. */
  align?: 'center' | 'start'
}) {
  return (
    <button
      type="button"
      role="checkbox"
      className={css.choice}
      aria-checked={checked}
      disabled={disabled}
      data-demo-focus={demoFocus || undefined}
      data-align={align === 'start' ? 'start' : undefined}
      onClick={() => onChecked(!checked)}
    >
      <span className={css.box} aria-hidden>{checked ? <IconCheck size={12} stroke={2.5} /> : null}</span>
      {labelHidden ? <span className={css.srOnly}>{label}</span> : <span className={css.choiceLabel}>{label}</span>}
    </button>
  )
}

export function Switch({
  checked, onChecked, label, disabled = false, labelHidden = false,
}: {
  checked: boolean
  onChecked: (checked: boolean) => void
  label: string
  disabled?: boolean
  /** Keep the name for assistive tech without printing it beside the track. */
  labelHidden?: boolean
}) {
  return (
    <button type="button" role="switch" className={css.switch} aria-checked={checked} disabled={disabled} onClick={() => onChecked(!checked)}>
      <span className={css.switchTrack} aria-hidden><span className={css.knob} /></span>
      {labelHidden ? <span className={css.srOnly}>{label}</span> : label}
    </button>
  )
}

export function Radio({
  checked, onChecked, label, disabled = false, name, value, labelHidden = false,
}: {
  checked: boolean
  onChecked: () => void
  label: string
  disabled?: boolean
  name?: string
  value?: string
  labelHidden?: boolean
}) {
  return (
    <button
      type="button"
      role="radio"
      className={css.choice}
      aria-checked={checked}
      disabled={disabled}
      name={name}
      value={value}
      onClick={onChecked}
    >
      <span className={css.radioDot} aria-hidden />
      {labelHidden ? <span className={css.srOnly}>{label}</span> : label}
    </button>
  )
}

export function RadioGroup({
  label, value, onValue, options, disabled = false,
}: {
  label: string
  value: string
  onValue: (value: string) => void
  options: { value: string; label: string; disabled?: boolean }[]
  disabled?: boolean
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'grid', gap: 8 }}>
      {options.map(option => (
        <Radio
          key={option.value}
          label={option.label}
          checked={value === option.value}
          disabled={disabled || option.disabled}
          onChecked={() => onValue(option.value)}
        />
      ))}
    </div>
  )
}
