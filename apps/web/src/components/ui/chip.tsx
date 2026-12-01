'use client'

import type { ReactNode } from 'react'
import css from './ui.module.css'

type Tone = 'neutral' | 'info' | 'wait' | 'ok' | 'bad'

export function Chip({
  children,
  pressed = false,
  onPressed,
  disabled = false,
  tone = 'neutral',
}: {
  children: ReactNode
  pressed?: boolean
  onPressed?: (pressed: boolean) => void
  disabled?: boolean
  tone?: Tone
}) {
  return (
    <button
      type="button"
      className={css.chip}
      aria-pressed={pressed}
      data-tone={tone}
      disabled={disabled}
      onClick={() => onPressed?.(!pressed)}
    >
      {children}
    </button>
  )
}
