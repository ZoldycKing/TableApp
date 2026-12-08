'use client'

import { IconCalendar, IconChevronDown, IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useDismiss } from './dismiss'
import { useFloatingPanel } from './floating-panel'
import { formatRuDate, formatRuTime, parseIsoDate, toIsoDate } from './format'
import css from './ui.module.css'

const WEEK = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']

function monthTitle(year: number, month: number) {
  const raw = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1))
  // ru-RU adds «г.» after the year — drop it for the calendar chrome.
  const cleaned = raw.replace(/\s*г\.?\s*$/u, '')
  return cleaned ? cleaned.charAt(0).toLocaleUpperCase('ru-RU') + cleaned.slice(1) : cleaned
}

function inRange(iso: string, min?: string, max?: string) {
  if (min && iso < min) return false
  if (max && iso > max) return false
  return true
}

function Calendar({
  cursor, onCursor, selected, range, min, max, onPick, hideNav = false,
}: {
  cursor: { year: number; month: number }
  onCursor: (next: { year: number; month: number }) => void
  selected: string[]
  range?: { from: string; to: string }
  min?: string
  max?: string
  onPick: (iso: string) => void
  hideNav?: boolean
}) {
  const first = new Date(cursor.year, cursor.month - 1, 1)
  const pad = (first.getDay() + 6) % 7
  const count = new Date(cursor.year, cursor.month, 0).getDate()
  const shift = (amount: number) => {
    const next = new Date(cursor.year, cursor.month - 1 + amount, 1)
    onCursor({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }
  return (
    <div className={css.calendar}>
      <div className={css.calHead} data-static={hideNav || undefined}>
        {hideNav ? <span /> : <button type="button" className={css.iconButton} aria-label="Предыдущий месяц" onClick={() => shift(-1)}><IconChevronLeft size={16} /></button>}
        <strong>{monthTitle(cursor.year, cursor.month)}</strong>
        {hideNav ? <span /> : <button type="button" className={css.iconButton} aria-label="Следующий месяц" onClick={() => shift(1)}><IconChevronRight size={16} /></button>}
      </div>
      <div className={css.week}>{WEEK.map(name => <span key={name}>{name}</span>)}</div>
      <div className={css.days}>
        {Array.from({ length: pad }, (_, index) => <span key={`pad-${index}`} />)}
        {Array.from({ length: count }, (_, index) => {
          const day = index + 1
          const iso = toIsoDate(new Date(cursor.year, cursor.month - 1, day))
          const pressed = selected.includes(iso)
          const inside = Boolean(range?.from && range.to && iso > range.from && iso < range.to)
          return (
            <button
              key={iso}
              type="button"
              className={css.day}
              aria-pressed={pressed}
              data-in-range={inside || undefined}
              data-range-start={range?.from === iso || undefined}
              data-range-end={range?.to === iso || undefined}
              disabled={!inRange(iso, min, max)}
              onClick={() => onPick(iso)}
            >
              {day}
            </button>
          )
        })}
      </div>
    </div>
  )
}

function useCursor(value: string) {
  const parsed = parseIsoDate(value) ?? new Date()
  return useState({ year: parsed.getFullYear(), month: parsed.getMonth() + 1 })
}

export function DateField({
  label, value, onValue, min, max, disabled = false, id, name, required = false, placeholder = 'Дата', className, labelHidden = false, defaultOpen = false, embedded = false, mask = 'full',
}: {
  label: string
  value: string
  onValue: (value: string) => void
  min?: string
  max?: string
  disabled?: boolean
  id?: string
  name?: string
  required?: boolean
  placeholder?: string
  className?: string
  labelHidden?: boolean
  /** Open the calendar as soon as the field mounts (inline cell editors). */
  defaultOpen?: boolean
  /** Fill a spreadsheet cell without a second border/chrome. */
  embedded?: boolean
  /** `day-month` shows/accepts дд.мм; stored value stays YYYY-MM-DD. */
  mask?: 'full' | 'day-month'
}) {
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [cursor, setCursor] = useCursor(value)
  const { panel, style } = useFloatingPanel(open, anchor)
  const inputRef = useRef<HTMLInputElement>(null)
  useDismiss(open, [root, panel], () => setOpen(false))
  useEffect(() => { setMounted(true) }, [])
  useEffect(() => { if (mounted && defaultOpen) setOpen(true) }, [mounted, defaultOpen])
  useEffect(() => {
    if (!open) return
    // Keep focus on the date field while the calendar is open so sibling selects
    // do not keep a focus ring from the previous tab stop.
    inputRef.current?.focus({ preventScroll: true })
  }, [open])
  const dayMonth = mask === 'day-month'
  const text = (() => {
    if (!dayMonth) return formatRuDate(value)
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    return match ? `${match[3]}.${match[2]}` : ''
  })()
  const shown = draft ?? text
  const commit = (raw: string) => {
    const trimmed = raw.trim()
    // Programmatic / paste ISO (YYYY-MM-DD) — keep the posted value, show RU mask.
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
    if (isoMatch) {
      const iso = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
      const parsed = parseIsoDate(iso)
      if (!parsed || toIsoDate(parsed) !== iso) return false
      setDraft(null)
      if (iso !== value) onValue(iso)
      return true
    }
    if (dayMonth) {
      const dm = /^(\d{2})\.(\d{2})$/.exec(trimmed)
      if (dm) {
        const year = /^(\d{4})-/.exec(value)?.[1] || String(new Date().getFullYear())
        const iso = `${year}-${dm[2]}-${dm[1]}`
        const parsed = parseIsoDate(iso)
        if (!parsed || toIsoDate(parsed) !== iso) return false
        setDraft(null)
        if (iso !== value) onValue(iso)
        return true
      }
    }
    const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(trimmed)
    if (!match) return false
    const iso = `${match[3]}-${match[2]}-${match[1]}`
    const parsed = parseIsoDate(iso)
    if (!parsed || toIsoDate(parsed) !== iso) return false
    setDraft(null)
    if (iso !== value) onValue(iso)
    return true
  }
  return (
    <div className={`${css.stack} ${className ?? ''}`} data-embedded={embedded || undefined} ref={root}>
      <span className={labelHidden ? css.srOnly : css.label} id={`${listId}-label`}>{label}</span>
      <div className={css.anchor} ref={anchor}>
        <div className={css.control} data-disabled={disabled || undefined} data-embedded={embedded || undefined}>
          <input
            ref={inputRef}
            id={id}
            className={`${css.controlInput} ${css.mono}`}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-labelledby={`${listId}-label`}
            aria-label={labelHidden ? label : undefined}
            aria-required={required || undefined}
            aria-expanded={open}
            aria-haspopup="dialog"
            disabled={disabled}
            placeholder={placeholder === 'Дата' ? (dayMonth ? 'дд.мм' : 'дд.мм.гггг') : placeholder}
            value={shown}
            onChange={event => {
              const raw = event.target.value
              if (!commit(raw)) setDraft(raw)
            }}
            onBlur={() => setDraft(null)}
          />
          <button
            type="button"
            className={css.controlAffix}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label={`Открыть календарь: ${label}`}
            tabIndex={-1}
            disabled={disabled}
            onMouseDown={event => {
              // Keep focus on the date input (and off sibling selects) when opening.
              event.preventDefault()
            }}
            onClick={() => {
              const parsed = parseIsoDate(value)
              if (parsed) setCursor({ year: parsed.getFullYear(), month: parsed.getMonth() + 1 })
              setOpen(current => !current)
              inputRef.current?.focus({ preventScroll: true })
            }}
          >
            <IconCalendar size={16} aria-hidden />
          </button>
        </div>
        <input type="hidden" name={name} value={value} />
        {open && mounted
          ? createPortal(
              <div
                ref={panel as RefObject<HTMLDivElement>}
                className={css.panelFixed}
                role="dialog"
                aria-label={label}
                data-floating-panel=""
                style={style}
              >
                <Calendar cursor={cursor} onCursor={setCursor} selected={value ? [value] : []} min={min} max={max} onPick={iso => { setDraft(null); onValue(iso); setOpen(false) }} />
              </div>,
              document.body,
            )
          : null}
      </div>
    </div>
  )
}

/** Month grid that stays open. The first click sets the start, the second sets the end. */
export function InlineRangeCalendar({
  from, to, onChange,
}: {
  from: string
  to: string
  onChange: (next: { from: string; to: string }) => void
}) {
  const [anchor, setAnchor] = useState<string | null>(null)
  const [cursor, setCursor] = useCursor(from || to)
  const pick = (iso: string) => {
    if (!anchor) {
      setAnchor(iso)
      onChange({ from: iso, to: '' })
      return
    }
    const next = iso < anchor ? { from: iso, to: anchor } : { from: anchor, to: iso }
    onChange(next)
    setAnchor(null)
  }
  return (
    <div className={css.stack}>
      <span className={css.label}>Срок</span>
      <Calendar cursor={cursor} onCursor={setCursor} selected={[from, to, anchor].filter((value): value is string => Boolean(value))} range={from && to ? { from, to } : undefined} onPick={pick} />
      <span className={css.hint}>{from && to ? `${formatRuDate(from)} – ${formatRuDate(to)}` : from ? `${formatRuDate(from)} — выберите конец` : 'Выберите начало и конец'}</span>
    </div>
  )
}

function monthPairStart(focus: string, dual: boolean) {
  const parsed = parseIsoDate(focus) ?? new Date()
  const year = parsed.getFullYear()
  const month = parsed.getMonth() + 1
  if (!dual) return { year, month }
  // Left = previous month, right = focus month (avoid a fully-disabled future month).
  const prev = new Date(year, month - 2, 1)
  return { year: prev.getFullYear(), month: prev.getMonth() + 1 }
}

export function DateRangeField({
  label, from, to, onChange, min, max, labelHidden = false, months = 1, presets, compact = false,
}: {
  label: string
  from: string
  to: string
  onChange: (next: { from: string; to: string }) => void
  min?: string
  max?: string
  labelHidden?: boolean
  /** Show one or two month grids (desktop range pickers). */
  months?: 1 | 2
  presets?: readonly { id: string; label: string; range: { from: string; to: string } }[]
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [anchor, setAnchor] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const focusDay = to || from || max || ''
  const [cursor, setCursor] = useState(() => monthPairStart(focusDay, months === 2))
  const [mounted, setMounted] = useState(false)
  const { panel, style } = useFloatingPanel(open, host)
  useDismiss(open, [root, panel], () => { setOpen(false); setAnchor(null) })
  useEffect(() => { setMounted(true) }, [])
  useEffect(() => {
    if (!open) return
    setCursor(monthPairStart(to || from || max || '', months === 2))
  }, [open, from, to, max, months])
  const text = from && to ? `${formatRuDate(from)} – ${formatRuDate(to)}` : from ? formatRuDate(from) : ''
  const pick = (iso: string) => {
    if (!anchor) {
      setAnchor(iso)
      onChange({ from: iso, to: '' })
      return
    }
    const next = iso < anchor ? { from: iso, to: anchor } : { from: anchor, to: iso }
    onChange(next)
    setAnchor(null)
    setOpen(false)
  }
  const nextMonth = useMemo(() => {
    const date = new Date(cursor.year, cursor.month, 1)
    return { year: date.getFullYear(), month: date.getMonth() + 1 }
  }, [cursor.year, cursor.month])
  const canShiftForward = useMemo(() => {
    if (!max) return true
    const maxDate = parseIsoDate(max)
    if (!maxDate) return true
    // Right pane is cursor+1; block › once the right pane is already the max month.
    const rightStart = new Date(nextMonth.year, nextMonth.month - 1, 1)
    const maxMonthStart = new Date(maxDate.getFullYear(), maxDate.getMonth(), 1)
    return rightStart < maxMonthStart
  }, [max, nextMonth.year, nextMonth.month])
  const shiftPair = (amount: number) => {
    if (amount > 0 && !canShiftForward) return
    const next = new Date(cursor.year, cursor.month - 1 + amount, 1)
    setCursor({ year: next.getFullYear(), month: next.getMonth() + 1 })
  }
  return (
    <div className={css.stack} ref={root} data-compact={compact || undefined}>
      <span className={labelHidden ? css.srOnly : css.label}>{label}</span>
      <div className={css.anchor} ref={host}>
        <button type="button" className={`${css.trigger} ${css.mono}`} data-empty={text ? undefined : true} data-compact={compact || undefined} aria-expanded={open} aria-haspopup="dialog" aria-label={label} onClick={() => setOpen(current => !current)}>
          <span>{text || 'Даты'}</span>
          <IconChevronDown size={14} aria-hidden />
        </button>
        {open && mounted
          ? createPortal(
              <div
                ref={panel as RefObject<HTMLDivElement>}
                className={css.panelFixed}
                role="dialog"
                aria-label={label}
                data-floating-panel=""
                data-range-months={months}
                style={style}
              >
                {presets?.length ? (
                  <div className={css.rangePresets} role="group" aria-label="Быстрый период">
                    {presets.map(preset => (
                      <button
                        key={preset.id}
                        type="button"
                        className={css.rangePreset}
                        data-active={(from === preset.range.from && to === preset.range.to) || undefined}
                        onClick={() => {
                          onChange(preset.range)
                          setAnchor(null)
                          setOpen(false)
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {months === 2 ? (
                  <div className={css.rangeMonths}>
                    <div className={css.rangeMonthNav}>
                      <button type="button" className={css.iconButton} aria-label="Предыдущие месяцы" onClick={() => shiftPair(-1)}><IconChevronLeft size={16} /></button>
                      <button type="button" className={css.iconButton} aria-label="Следующие месяцы" disabled={!canShiftForward} onClick={() => shiftPair(1)}><IconChevronRight size={16} /></button>
                    </div>
                    <div className={css.rangeMonthGrid}>
                      <Calendar hideNav cursor={cursor} onCursor={setCursor} selected={[from, to, anchor].filter((value): value is string => Boolean(value))} range={from && to ? { from, to } : undefined} min={min} max={max} onPick={pick} />
                      <Calendar hideNav cursor={nextMonth} onCursor={setCursor} selected={[from, to, anchor].filter((value): value is string => Boolean(value))} range={from && to ? { from, to } : undefined} min={min} max={max} onPick={pick} />
                    </div>
                  </div>
                ) : (
                  <Calendar cursor={cursor} onCursor={setCursor} selected={[from, to, anchor].filter((value): value is string => Boolean(value))} range={from && to ? { from, to } : undefined} min={min} max={max} onPick={pick} />
                )}
              </div>,
              document.body,
            )
          : null}
      </div>
    </div>
  )
}

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0'))
const MINUTES = ['00', '05', '10', '15', '20', '25', '30', '35', '40', '45', '50', '55']

export function TimeField({
  label, value, onValue, disabled = false, id, name, className, labelHidden = false,
}: {
  label: string
  value: string
  onValue: (value: string) => void
  disabled?: boolean
  id?: string
  name?: string
  className?: string
  labelHidden?: boolean
}) {
  const [mounted, setMounted] = useState(false)
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const host = useRef<HTMLDivElement>(null)
  const { panel, style } = useFloatingPanel(open, host)
  useDismiss(open, [root, panel], () => setOpen(false))
  useEffect(() => { setMounted(true) }, [])
  const text = formatRuTime(value)
  const [hour, minute] = text ? text.split(':') : ['12', '00']
  const choose = (nextHour: string, nextMinute: string) => onValue(`${nextHour}:${nextMinute}`)
  const hours = useMemo(() => HOURS, [])
  return (
    <div className={`${css.stack} ${className ?? ''}`} ref={root}>
      <span className={labelHidden ? css.srOnly : css.label}>{label}</span>
      <div className={css.anchor} ref={host}>
        <button
          type="button"
          className={`${css.trigger} ${css.mono}`}
          data-empty={text ? undefined : true}
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label={`Время, ${label}`}
          disabled={disabled}
          onClick={() => setOpen(current => !current)}
        >
          <span>{text || 'Время'}</span>
          <IconChevronDown size={14} aria-hidden />
        </button>
        <input
          id={id}
          className={css.valueSink}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={label}
          disabled={disabled}
          name={name}
          value={value}
          onChange={event => {
            const next = event.target.value
            if (/^\d{2}:\d{2}$/.test(next)) onValue(next)
          }}
        />
        {open && mounted
          ? createPortal(
              <div
                ref={panel as RefObject<HTMLDivElement>}
                className={css.panelFixed}
                role="dialog"
                aria-label={label}
                data-floating-panel=""
                style={style}
              >
                <div className={css.times}>
                  <div className={css.timeCol} aria-label="Часы">
                    {hours.map(item => <button key={item} type="button" className={css.timeCell} aria-pressed={item === hour} onClick={() => choose(item, minute || '00')}>{item}</button>)}
                  </div>
                  <div className={css.timeCol} aria-label="Минуты">
                    {MINUTES.map(item => <button key={item} type="button" className={css.timeCell} aria-pressed={item === minute} onClick={() => choose(hour || '12', item)}>{item}</button>)}
                  </div>
                </div>
              </div>,
              document.body,
            )
          : null}
      </div>
    </div>
  )
}
