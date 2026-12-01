'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { useDismiss } from './dismiss'
import css from './ui.module.css'

export function Tooltip({
  content,
  children,
  placement = 'top',
}: {
  content: string
  children: ReactNode
  placement?: 'top' | 'bottom'
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const tipId = useId()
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
      <span aria-describedby={open ? tipId : undefined}>{children}</span>
      {open ? <span className={css.tooltip} data-placement={placement} role="tooltip" id={tipId}>{content}</span> : null}
    </span>
  )
}
