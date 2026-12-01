'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { useDismiss } from './dismiss'
import css from './ui.module.css'

export function Tooltip({
  content,
  children,
  placement = 'top',
  forceOpen = false,
}: {
  content: string
  children: ReactNode
  placement?: 'top' | 'bottom'
  /** Keep the tip visible for demos / screenshots. */
  forceOpen?: boolean
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const tipId = useId()
  const shown = forceOpen || open
  useDismiss(open, root, () => setOpen(false))
  return (
    <span
      className={css.tooltipWrap}
      ref={root}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <span aria-describedby={shown ? tipId : undefined}>{children}</span>
      {shown ? <span className={css.tooltip} data-placement={placement} role="tooltip" id={tipId}>{content}</span> : null}
    </span>
  )
}
