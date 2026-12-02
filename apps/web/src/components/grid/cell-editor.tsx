'use client'

import { formatPhone } from '@tableapp/import'
import { dateInstant, fieldTimeZone, instantToWallClock, type Attachment, type Field } from '@tableapp/schema'
import type { KeyboardEvent, ReactNode, Ref } from 'react'
import { useEffect, useRef, useState } from 'react'
import { FileUpload } from '@/components/file-upload'
import { Avatar, Button, Checkbox, DateField, Select, TimeField } from '@/components/ui'
import { builderV2FormatMoneyGrouped, builderV2IsMoneyFieldLabel, builderV2MoneyInputChange, builderV2ParseMoneyInput } from '@/lib/builder-v2-money'
import { useUnsaved } from '@/lib/unsaved'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { ChoiceChip } from './cell-content'

type EditorProps = {
  field: Field
  value: unknown
  /** Заголовки строк связанной таблицы: id -> как показать человеку. */
  relatedOptions?: { id: string; title: string }[]
  people?: WorkspacePerson[]
  onCommit: (value: unknown, navigate?: 'next' | 'previous' | 'below' | 'above' | 'save') => void
  onCancel: () => void
}

/**
 * Дата хранится мгновением в ISO, а вводится и показывается по времени
 * продукта. Раньше поле ввода показывало срез UTC, а сохраняло время браузера:
 * дата менялась сама, если открыть ячейку и нажать «Готово».
 */
function toDateInput(value: unknown, withTime: boolean, zone: string): string {
  if (!value) return ''
  const instant = dateInstant(value, zone)
  const wall = instant === null ? null : instantToWallClock(new Date(instant), zone)
  if (!wall) return ''
  return withTime ? `${wall.date}T${wall.time}` : wall.date
}

/** Обратное преобразование: «2026-03-16T09:30» из поля ввода → мгновение. */
function fromDateInput(draft: string, zone: string): string | null {
  const instant = dateInstant(draft, zone)
  return instant === null ? null : new Date(instant).toISOString()
}

function splitDateTimeDraft(draft: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(draft)
  return { date: match?.[1] ?? '', time: match?.[2] ?? '12:00' }
}

function moneyField(field: Field): boolean {
  return field.type === 'number' && (field.options.format === 'currency' || builderV2IsMoneyFieldLabel(field.name))
}

/** Fits the cell exactly: inset frame (like focus), no outer border that spills into neighbors. */
const SHARED =
  'absolute inset-0 z-10 box-border flex w-full items-center bg-surface px-2 text-sm outline-none shadow-[inset_0_0_0_2px_var(--sc-accent)]'

const PANEL =
  'absolute left-0 top-full z-20 mt-1 min-w-48 max-h-48 overflow-y-auto rounded-lg border border-[color:var(--sc-border)] bg-surface p-2 shadow-lg'

function blurCommit(
  event: { currentTarget: HTMLElement; relatedTarget: EventTarget | null },
  commit: () => void,
) {
  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commit()
}

function PersonOption({ person }: { person: WorkspacePerson }) {
  return <Avatar id={person.id} size={20} label={personLabel(person)} />
}

export function CellEditor({ field, value, relatedOptions, people = [], onCommit, onCancel }: EditorProps) {
  const [error, setError] = useState('')
  const [selectedValues, setSelectedValues] = useState<string[]>(Array.isArray(value) ? value.map(String) : [])
  const [draft, setDraft] = useState(() => {
    if (field.type === 'date') return toDateInput(value, false, fieldTimeZone(field))
    if (field.type === 'datetime') return toDateInput(value, true, fieldTimeZone(field))
    if (moneyField(field)) {
      const n = typeof value === 'number' ? value : value == null || value === '' ? null : Number(value)
      return n == null || !Number.isFinite(n) ? '' : builderV2FormatMoneyGrouped(n)
    }
    return value === null || value === undefined ? '' : String(value)
  })

  const ref = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null)

  /*
   * Пока ячейка открыта, живые обновления ждут: перечитывание страницы
   * заменило бы строку целиком вместе с тем, что человек уже набрал.
   * Отметка снимается сама при закрытии редактора.
   */
  useUnsaved(`cell:${field.id}`, true)

  useEffect(() => {
    const element = inputRef.current ?? ref.current
    // preventScroll: popovers are portaled; focusing the trigger must not yank
    // the spreadsheet sideways when the last column is only partly on screen.
    element?.focus({ preventScroll: true })
    const focusable =
      inputRef.current
      ?? ref.current?.querySelector<HTMLElement>(
        'input:not([type="hidden"]),textarea,button,[role="checkbox"]',
      )
    focusable?.focus({ preventScroll: true })
    if (focusable instanceof HTMLInputElement || focusable instanceof HTMLTextAreaElement) {
      focusable.select()
    }
  }, [])

  const commit = (navigate?: 'next' | 'previous' | 'below' | 'above' | 'save') => {
    if (field.type === 'multi_select' || (field.type === 'relation' && field.options.allowMultiple) || field.type === 'member') {
      return onCommit(selectedValues, navigate)
    }
    if (field.type === 'number') {
      if (moneyField(field)) {
        if (draft.trim() === '') return onCommit(null, navigate)
        const parsed = builderV2ParseMoneyInput(draft)
        if (parsed === null || Number.isNaN(parsed)) {
          setError('Введите сумму.')
          return
        }
        return onCommit(parsed, navigate)
      }
      const normalized = draft.trim().replace(/\s/g, '').replace(',', '.')
      if (normalized === '') return onCommit(null, navigate)
      const parsed = Number(normalized)
      if (!Number.isFinite(parsed)) {
        setError('Введите число.')
        return
      }
      return onCommit(parsed, navigate)
    }
    if (field.type === 'date' || field.type === 'datetime') {
      if (draft === '') return onCommit(null, navigate)
      const parsed = fromDateInput(draft, fieldTimeZone(field))
      if (parsed !== null) onCommit(parsed, navigate)
      else setError('Проверьте дату.')
      return
    }
    if (field.type === 'phone') {
      const trimmed = draft.trim()
      return onCommit(trimmed ? formatPhone(trimmed) : null, navigate)
    }
    return onCommit(draft === '' ? null : draft, navigate)
  }

  const handleKey = (event: KeyboardEvent) => {
    event.stopPropagation()
    if (event.key === 'Tab') {
      event.preventDefault()
      commit(event.shiftKey ? 'previous' : 'next')
      return
    }
    const multiline = field.type === 'long_text' && event.shiftKey
    if (event.key === 'Enter' && !multiline) {
      event.preventDefault()
      commit(event.ctrlKey || event.metaKey ? 'save' : event.shiftKey ? 'above' : 'below')
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  if (field.type === 'attachment' || field.type === 'image') {
    const current = Array.isArray(value) ? (value as Attachment[]) : []
    return (
      <div className="absolute left-0 top-0 z-20 min-w-64 rounded-lg border-2 border-accent-400 bg-surface p-2 shadow-lg">
        <FileUpload
          value={current}
          maxCount={field.options.maxCount}
          compact
          onChange={(next) => onCommit(next)}
        />
        <Button type="button" variant="ghost" size="sm" onClick={onCancel} className="mt-1 w-full">
          Готово
        </Button>
      </div>
    )
  }

  if (field.type === 'member' || (field.type === 'email' && people.length > 0)) {
    const asMember = field.type === 'member'
    const currentId = asMember
      ? (selectedValues[0] ?? '')
      : (people.find((person) => person.email.toLowerCase() === String(value ?? '').toLowerCase())?.id ?? '')
    const options = [
      { value: '', label: 'Не назначен', icon: undefined as ReactNode },
      ...people.map((person) => ({
        value: person.id,
        label: personLabel(person),
        icon: <PersonOption person={person} />,
      })),
    ]
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={SHARED}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onCancel()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel()
        }}
      >
        <Select
          label={field.name}
          labelHidden
          compact
          embedded
          value={currentId}
          options={options}
          placeholder="Не назначен"
          defaultOpen
          onValue={(next) => {
            if (asMember) onCommit(next ? [next] : [])
            else {
              const person = people.find((item) => item.id === next)
              onCommit(person ? person.email : null)
            }
          }}
        />
      </div>
    )
  }

  if (field.type === 'relation') {
    const options = relatedOptions ?? []

    if (!field.options.allowMultiple) {
      const selectOptions = [
        { value: '', label: '—' },
        ...options.map((option) => ({ value: option.id, label: option.title })),
      ]
      return (
        <div
          ref={ref}
          tabIndex={-1}
          className={SHARED}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onCancel()
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onCancel()
          }}
        >
          <Select
            label={field.name}
            labelHidden
            value={selectedValues[0] ?? ''}
            options={selectOptions}
            placeholder="—"
            defaultOpen
            onValue={(next) => onCommit(next ? [next] : [])}
          />
        </div>
      )
    }

    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={PANEL}
        onBlur={(event) => blurCommit(event, () => commit())}
        onKeyDown={handleKey}
        role="group"
        aria-label={field.name}
      >
        {options.map((option) => (
          <Checkbox
            key={option.id}
            label={option.title}
            checked={selectedValues.includes(option.id)}
            onChecked={(checked) =>
              setSelectedValues((current) =>
                checked ? [...current, option.id] : current.filter((item) => item !== option.id),
              )
            }
          />
        ))}
      </div>
    )
  }

  if (field.type === 'multi_select') {
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={PANEL}
        onBlur={(event) => blurCommit(event, () => commit())}
        onKeyDown={handleKey}
        role="group"
        aria-label={field.name}
      >
        {field.options.choices.map((choice) => (
          <Checkbox
            key={choice.id}
            label={choice.name}
            checked={selectedValues.includes(choice.id)}
            onChecked={(checked) =>
              setSelectedValues((current) =>
                checked ? [...current, choice.id] : current.filter((item) => item !== choice.id),
              )
            }
          />
        ))}
      </div>
    )
  }

  if (field.type === 'single_select') {
    const current = field.options.choices.find((choice) => choice.id === draft)
    const selectOptions = [
      { value: '', label: 'Без статуса' },
      ...field.options.choices.map((choice) => ({
        value: choice.id,
        // Chip carries the visible name; empty label avoids duplicating it next to the icon.
        label: '',
        icon: <ChoiceChip name={choice.name} color={choice.color} />,
      })),
    ]
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={SHARED}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onCancel()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onCancel()
          if (event.key === 'Tab') {
            event.preventDefault()
            event.stopPropagation()
            onCommit(draft === '' ? null : draft, event.shiftKey ? 'previous' : 'next')
          }
        }}
      >
        <Select
          label={field.name}
          labelHidden
          compact
          embedded
          value={draft}
          options={selectOptions}
          placeholder="Без статуса"
          defaultOpen
          leading={current ? <ChoiceChip name={current.name} color={current.color} /> : undefined}
          onValue={(next) => onCommit(next === '' ? null : next)}
        />
      </div>
    )
  }

  if (field.type === 'long_text') {
    return (
      <textarea
        ref={inputRef as Ref<HTMLTextAreaElement>}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => commit()}
        onKeyDown={handleKey}
        rows={4}
        className={`${SHARED} h-auto min-h-full resize-y`}
      />
    )
  }

  if (field.type === 'date') {
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={SHARED}
        onBlur={(event) => blurCommit(event, () => commit())}
        onKeyDown={handleKey}
      >
        <DateField
          label={field.name}
          labelHidden
          embedded
          value={draft}
          defaultOpen
          className="min-w-0 flex-1"
          onValue={(next) => {
            setDraft(next)
            setError('')
            if (next) {
              const parsed = fromDateInput(next, fieldTimeZone(field))
              if (parsed !== null) onCommit(parsed)
              else setError('Проверьте дату.')
            } else onCommit(null)
          }}
        />
        {error ? (
          <span role="alert" className="pointer-events-none absolute left-2 top-full z-30 mt-1 block rounded bg-surface px-1 text-xs text-red-700 shadow">
            {error}
          </span>
        ) : null}
      </div>
    )
  }

  if (field.type === 'datetime') {
    const { date: datePart, time: timePart } = splitDateTimeDraft(draft)
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className="absolute left-0 top-0 z-20 flex min-w-64 flex-col gap-2 rounded-lg border-2 border-accent-400 bg-surface p-2 shadow-lg"
        onBlur={(event) => blurCommit(event, () => commit())}
        onKeyDown={handleKey}
      >
        <DateField
          label={field.name}
          labelHidden
          value={datePart}
          defaultOpen
          onValue={(next) => {
            setDraft(next ? `${next}T${timePart || '12:00'}` : '')
            setError('')
          }}
        />
        <TimeField
          label="Время"
          labelHidden
          value={timePart}
          onValue={(next) => {
            if (!datePart) return
            setDraft(`${datePart}T${next}`)
            setError('')
          }}
        />
        {error ? (
          <span role="alert" className="text-xs text-red-700">
            {error}
          </span>
        ) : null}
      </div>
    )
  }

  if (moneyField(field)) {
    return (
      <>
        <input
          ref={inputRef as Ref<HTMLInputElement>}
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(event) => {
            const next = builderV2MoneyInputChange(event.target.value, event.target.selectionStart ?? event.target.value.length)
            if (!next) return
            setDraft(next.text)
            setError('')
            requestAnimationFrame(() => {
              const el = inputRef.current
              if (el instanceof HTMLInputElement) el.setSelectionRange(next.caret, next.caret)
            })
          }}
          aria-label={field.name}
          aria-invalid={!!error}
          onBlur={() => commit()}
          onKeyDown={handleKey}
          className={`${SHARED} text-right tabular-nums`}
        />
        {error ? (
          <span
            role="alert"
            className="absolute left-0 top-full z-30 w-max max-w-64 rounded-lg border border-red-200 bg-surface p-2 text-xs text-red-700 shadow-soft"
          >
            {error}
          </span>
        ) : null}
      </>
    )
  }

  const inputType =
    field.type === 'email' ? 'email'
      : field.type === 'url' ? 'url'
        : field.type === 'phone' ? 'tel'
          : 'text'

  return (
    <>
      <input
        ref={inputRef as Ref<HTMLInputElement>}
        type={inputType}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value)
          setError('')
        }}
        aria-label={field.name}
        aria-invalid={!!error}
        onBlur={() => commit()}
        onKeyDown={handleKey}
        className={SHARED}
      />
      {error ? (
        <span
          role="alert"
          className="absolute left-0 top-full z-30 w-max max-w-64 rounded-lg border border-red-200 bg-surface p-2 text-xs text-red-700 shadow-soft"
        >
          {error}
        </span>
      ) : null}
    </>
  )
}
