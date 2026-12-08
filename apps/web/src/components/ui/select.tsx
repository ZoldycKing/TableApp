'use client'

import { IconCheck, IconChevronDown } from '@tabler/icons-react'
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useDismiss } from './dismiss'
import { useFloatingPanel } from './floating-panel'
import css from './ui.module.css'

export type SelectOption = { value: string; label: string; icon?: ReactNode }

export function Select({
  label, value, options, onValue, placeholder = 'Выберите', disabled = false, name, labelHidden = false, compact = false, embedded = false, leading, defaultOpen = false,
}: {
  label: string
  value: string
  options: SelectOption[]
  onValue: (value: string) => void
  placeholder?: string
  disabled?: boolean
  name?: string
  /** The row next to the control already names it; the label stays for assistive tech only. */
  labelHidden?: boolean
  /** Match toolbar `Button size="sm"` height (36px). */
  compact?: boolean
  /** Fill a spreadsheet cell without a second border/chrome. */
  embedded?: boolean
  /** Icon drawn left of the selected label (e.g. field type). */
  leading?: ReactNode
  /** Open the list as soon as the control mounts (inline cell editors). */
  defaultOpen?: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const native = useRef<HTMLSelectElement>(null)
  const listId = useId()
  // Embedded cell editors in the last column need end-align so the menu
  // shares the cell's right edge and stays on-screen.
  const { panel, style } = useFloatingPanel(open, anchor, 'bottom', embedded ? 'end' : 'auto')
  useDismiss(open, [root, panel], () => setOpen(false))

  useEffect(() => {
    setMounted(true)
  }, [])

  // Open after mount so SSR/hydration never emit a portal tree the server skipped.
  useEffect(() => {
    if (!mounted || !defaultOpen) return
    setOpen(true)
  }, [mounted, defaultOpen])

  const current = options.find(option => option.value === value)
  const leadingIcon = leading ?? current?.icon
  return (
    <div className={css.stack} data-compact={compact || embedded || undefined} data-embedded={embedded || undefined} ref={root}>
      <span className={labelHidden ? css.srOnly : css.label} id={`${listId}-label`}>{label}</span>
      <div className={css.anchor} ref={anchor}>
        {/*
          Native select stays the labelled form control so runtime tests and
          programmatic change events (fireEvent.change / .value) keep working.
          The custom trigger is visual only.
        */}
        <select
          ref={native}
          className={css.srOnly}
          aria-labelledby={`${listId}-label`}
          disabled={disabled}
          name={name}
          value={value}
          onChange={event => onValue(event.target.value)}
          onFocus={() => {
            if (!disabled) setOpen(true)
          }}
        >
          <option value="">{placeholder}</option>
          {options.map(option => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
        <button
          type="button"
          className={css.trigger}
          data-empty={current ? undefined : true}
          data-compact={compact || embedded || undefined}
          data-embedded={embedded || undefined}
          aria-hidden
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            setOpen(currentOpen => !currentOpen)
            native.current?.focus({ preventScroll: true })
          }}
        >
          <span className={css.triggerValue}>
            {leadingIcon ? (
              <span className={css.triggerLeading} aria-hidden={current?.label ? true : undefined}>
                {leadingIcon}
              </span>
            ) : null}
            <span>{current?.label || (leadingIcon ? '' : placeholder)}</span>
          </span>
          <IconChevronDown size={14} aria-hidden />
        </button>
        {open && mounted
          ? createPortal(
              <ul
                ref={panel as RefObject<HTMLUListElement>}
                className={css.panelFixed}
                id={listId}
                role="listbox"
                aria-labelledby={`${listId}-label`}
                data-floating-panel=""
                style={style}
              >
                {options.map(option => (
                  <li key={option.value} role="presentation">
                    <button
                      type="button"
                      role="option"
                      className={css.option}
                      aria-selected={option.value === value}
                      onClick={() => { onValue(option.value); setOpen(false) }}
                    >
                      <span className={css.triggerValue}>
                        {option.icon ? (
                          <span className={css.triggerLeading} aria-hidden={option.label ? true : undefined}>
                            {option.icon}
                          </span>
                        ) : null}
                        <span>{option.label}</span>
                      </span>
                      {option.value === value ? <IconCheck size={14} aria-hidden /> : null}
                    </button>
                  </li>
                ))}
              </ul>,
              document.body,
            )
          : null}
      </div>
    </div>
  )
}
