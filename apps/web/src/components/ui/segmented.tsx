'use client'

import css from './ui.module.css'

export function Segmented({
  label,
  value,
  onValue,
  options,
  disabled = false,
  fullWidth = false,
}: {
  label: string
  value: string
  onValue: (value: string) => void
  options: { value: string; label: string; disabled?: boolean }[]
  disabled?: boolean
  /** Stretch across the form row (login intent, filters). */
  fullWidth?: boolean
}) {
  return (
    <div
      className={css.segmented}
      role="radiogroup"
      aria-label={label}
      data-full={fullWidth || undefined}
    >
      {options.map(option => (
        <button
          key={option.value}
          type="button"
          role="radio"
          className={css.segment}
          aria-checked={value === option.value}
          disabled={disabled || option.disabled}
          onClick={() => onValue(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
