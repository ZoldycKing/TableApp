'use client'

import { IconX } from '@tabler/icons-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import css from './ui.module.css'

export function Modal({
  title, description, open, onClose, children, footer, size = 'md', sheet = false, flush = false,
}: {
  title: string
  /** Muted-строка под заголовком (например, пояснение лимита). */
  description?: ReactNode
  open: boolean
  onClose: () => void
  children?: ReactNode
  footer?: ReactNode
  /** `lg` ≈ 640px — сетки и пикеры, где 32rem обрезает содержимое. */
  size?: 'md' | 'lg'
  /** На узком экране — шторка снизу; на ≥768 остаётся по центру. */
  sheet?: boolean
  /** Без padding у body — контент на всю площадь (чат в шторке). */
  flush?: boolean
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const root = panel.current
    const focus =
      root?.querySelector<HTMLElement>('[data-autofocus]')
      ?? root?.querySelector<HTMLElement>('input:not([type="hidden"]),textarea,[role="searchbox"]')
      ?? root?.querySelector<HTMLElement>('[aria-pressed="true"]')
      ?? root?.querySelector<HTMLElement>('button:not([aria-label="Закрыть"]),a,[tabindex]:not([tabindex="-1"])')
    focus?.focus()
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('keydown', escape)
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [open, onClose])
  if (!open || typeof document === 'undefined') return null
  return createPortal(
    <div
      className={css.scrim}
      data-sheet={sheet ? 'true' : undefined}
      onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}
    >
      <div
        className={css.modal}
        data-size={size === 'lg' ? 'lg' : undefined}
        data-sheet={sheet ? 'true' : undefined}
        data-flush={flush ? 'true' : undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        ref={panel}
      >
        <div className={css.modalHead}>
          <div className={css.modalHeadCopy}>
            <h2 id={titleId}>{title}</h2>
            {description ? <p className={css.modalDesc}>{description}</p> : null}
          </div>
          <button type="button" className={css.iconButton} aria-label="Закрыть" onClick={onClose}><IconX size={18} /></button>
        </div>
        {children ? <div className={css.modalBody}>{children}</div> : null}
        {footer ? <div className={css.modalFoot}>{footer}</div> : null}
      </div>
    </div>,
    document.body,
  )
}
