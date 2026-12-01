'use client'

import { DotsThreeIcon } from '@phosphor-icons/react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/** A disclosure with ordinary links: native Tab navigation, Escape and outside dismissal. */
export function TableActionsMenu({
  children,
  iconOnly = false,
}: {
  children: ReactNode
  /** Compact trigger for narrow headers (⋯). */
  iconOnly?: boolean
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => { if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false) }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); trigger.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  return (
    <div
      ref={root}
      className={`relative min-w-0 max-w-full ${iconOnly ? '' : 'ms-auto'}`}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label="Действия с таблицей"
        onClick={() => setOpen(value => !value)}
        className={
          iconOnly
            ? 'inline-flex size-9 items-center justify-center rounded-[var(--sc-radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] focus-visible:ring-2 focus-visible:ring-accent-400'
            : 'inline-flex min-h-9 items-center gap-2 rounded-[var(--sc-radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium focus-visible:ring-2 focus-visible:ring-accent-400'
        }
      >
        {iconOnly ? <DotsThreeIcon size={18} aria-hidden /> : <>Действия с таблицей <DotsThreeIcon size={16} aria-hidden /></>}
      </button>
      {open ? (
        <div
          id={id}
          role="region"
          aria-label="Действия с таблицей"
          onClick={event => { if ((event.target as Element).closest('a,button')) { setOpen(false); trigger.current?.focus() } }}
          className="absolute right-0 top-full z-30 mt-2 flex max-h-[70dvh] w-64 max-w-[calc(100vw-2.5rem)] flex-col gap-1 overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-2 shadow-soft [&>a]:min-h-11 [&>a]:border-0 [&>a]:text-left [&>button]:min-h-11 [&>button]:border-0 [&>button]:text-left [&>span]:mt-1 [&>span]:min-h-11"
        >
          {children}
        </div>
      ) : null}
    </div>
  )
}
