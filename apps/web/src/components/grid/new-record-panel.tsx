'use client'

import { dateInstant, fieldTimeZone, instantToWallClock, isComputed, type Attachment, type Field } from '@tableapp/schema'
import { IconTrash, IconX } from '@tabler/icons-react'
import { useEffect, useId, useRef, useState, type Ref } from 'react'
import { FileUpload } from '@/components/file-upload'
import { Avatar, Button, Checkbox, DateField, Select, TextField, TimeField } from '@/components/ui'
import ui from '@/components/ui/ui.module.css'
import { formatPhone } from '@tableapp/import'
import {
  builderV2FormatMoneyGrouped,
  builderV2IsMoneyFieldLabel,
  builderV2MoneyInputChange,
  builderV2ParseMoneyInput,
} from '@/lib/builder-v2-money'
import type { TitleIndex } from '@/lib/table-export'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { ChoiceChip } from './cell-content'

type Props = {
  open: boolean
  fields: Field[]
  people?: WorkspacePerson[]
  relatedTitles?: TitleIndex
  saving?: boolean
  /** Create empty row (default) or edit an existing one with the same kit editors. */
  mode?: 'create' | 'edit'
  /** Seed values when `mode="edit"` (and on reopen). */
  initialData?: Record<string, unknown>
  onSave: (data: Record<string, unknown>) => Promise<boolean>
  onCancel: () => void
  /** Edit mode only: delete the open row (same undo toast as the grid). */
  onDelete?: () => void
}

/** Side panel (desktop) / full-viewport sheet (mobile) for creating or editing a table row. */
export function NewRecordPanel({
  open,
  fields,
  people = [],
  relatedTitles = {},
  saving,
  mode = 'create',
  initialData,
  onSave,
  onCancel,
  onDelete,
}: Props) {
  const titleId = useId()
  const writable = fields.filter(field => !isComputed(field.type))
  const editing = mode === 'edit'
  const [data, setData] = useState<Record<string, unknown>>(() => (
    editing ? { ...emptyData(writable), ...pickWritable(writable, initialData) } : emptyData(writable)
  ))
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setData(editing ? { ...emptyData(writable), ...pickWritable(writable, initialData) } : emptyData(writable))
    setError(null)
  }, [open, mode]) // eslint-disable-line react-hooks/exhaustive-deps -- remount via key when the edited row changes; seed only on open

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); onCancel() }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, onCancel])

  if (!open) return null

  const setField = (fieldId: string, value: unknown) => {
    setData(current => ({ ...current, [fieldId]: value }))
    setError(null)
  }

  const submit = async () => {
    const ok = await onSave(data)
    if (!ok) setError('Не удалось сохранить запись. Проверьте поля и повторите попытку.')
  }

  const titleField = fields[0]
  const titleValue = titleField
    ? String(data[titleField.id] ?? '').trim()
    : ''
  const heading = editing ? (titleValue || 'Без названия') : 'Новая запись'

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-ink/20" onClick={onCancel}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={event => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col border-l border-[var(--color-border-subtle)] bg-surface shadow-lift max-md:max-w-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <header className="flex items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] px-5 py-4">
          <h2 id={titleId} className="min-w-0 truncate text-base font-semibold">{heading}</h2>
          <button type="button" className={ui.iconButton} aria-label="Закрыть" onClick={onCancel}>
            <IconX size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {writable.map(field => (
            field.type === 'checkbox' ? (
              <div key={field.id}>
                <RecordFieldControl
                  id={`new-record-${field.id}`}
                  field={field}
                  value={data[field.id]}
                  people={people}
                  relatedTitles={relatedTitles}
                  onChange={value => setField(field.id, value)}
                />
              </div>
            ) : (
              <div key={field.id} className="space-y-1.5">
                <label className="block text-sm font-medium" htmlFor={`new-record-${field.id}`}>{field.name}</label>
                <RecordFieldControl
                  id={`new-record-${field.id}`}
                  field={field}
                  value={data[field.id]}
                  people={people}
                  relatedTitles={relatedTitles}
                  onChange={value => setField(field.id, value)}
                />
              </div>
            )
          ))}
          {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
        </div>

        <footer className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border-subtle)] px-5 py-4">
          {editing && onDelete ? (
            <button
              type="button"
              className={ui.iconButton}
              aria-label="Удалить"
              title="Удалить"
              disabled={saving}
              onClick={onDelete}
            >
              <IconTrash size={18} />
            </button>
          ) : null}
          <div className="ml-auto flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={saving} onClick={() => void submit()}>
              {saving ? 'Сохраняем…' : 'Сохранить'}
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={saving} onClick={onCancel}>Отмена</Button>
          </div>
        </footer>
      </aside>
    </div>
  )
}

function emptyData(fields: Field[]): Record<string, unknown> {
  return Object.fromEntries(fields.map(field => {
    if (field.type === 'checkbox') return [field.id, false]
    if (field.type === 'relation' || field.type === 'multi_select' || field.type === 'member') return [field.id, []]
    return [field.id, null]
  }))
}

function pickWritable(fields: Field[], source?: Record<string, unknown>): Record<string, unknown> {
  if (!source) return {}
  const next: Record<string, unknown> = {}
  for (const field of fields) {
    if (field.id in source) next[field.id] = source[field.id]
  }
  return next
}

function RecordFieldControl({
  id, field, value, people, relatedTitles, onChange,
}: {
  id: string
  field: Field
  value: unknown
  people: WorkspacePerson[]
  relatedTitles: TitleIndex
  onChange: (value: unknown) => void
}) {
  if (field.type === 'attachment' || field.type === 'image') {
    return (
      <FileUpload
        value={Array.isArray(value) ? value as Attachment[] : []}
        maxCount={field.options.maxCount}
        onChange={onChange}
      />
    )
  }
  if (field.type === 'checkbox') {
    return <Checkbox label={field.name} checked={value === true} onChecked={onChange} />
  }
  if (field.type === 'member' || (field.type === 'email' && people.length > 0)) {
    const asMember = field.type === 'member'
    const selected = asMember
      ? (Array.isArray(value) ? String(value[0] ?? '') : '')
      : (people.find(person => person.email.toLowerCase() === String(value ?? '').toLowerCase())?.id ?? '')
    return (
      <Select
        label={field.name}
        labelHidden
        value={selected}
        placeholder="Не назначен"
        options={[
          { value: '', label: 'Не назначен' },
          ...people.map(person => ({
            value: person.id,
            label: personLabel(person),
            icon: <Avatar id={person.id} size={20} label={personLabel(person)} />,
          })),
        ]}
        onValue={next => {
          if (asMember) onChange(next ? [next] : [])
          else onChange(people.find(person => person.id === next)?.email ?? null)
        }}
      />
    )
  }
  if (field.type === 'single_select') {
    const current = field.options.choices.find(choice => choice.id === value)
    return (
      <Select
        label={field.name}
        labelHidden
        value={typeof value === 'string' ? value : ''}
        placeholder="Без статуса"
        leading={current ? <ChoiceChip name={current.name} color={current.color} /> : undefined}
        options={[
          { value: '', label: 'Без статуса' },
          ...field.options.choices.map(choice => ({
            value: choice.id,
            label: '',
            icon: <ChoiceChip name={choice.name} color={choice.color} />,
          })),
        ]}
        onValue={next => onChange(next === '' ? null : next)}
      />
    )
  }
  if (field.type === 'multi_select' || field.type === 'relation') {
    const options = field.type === 'relation'
      ? (relatedTitles[field.options.tableId] ?? [])
      : field.options.choices.map(choice => ({ id: choice.id, title: choice.name }))
    const selected = Array.isArray(value) ? value.map(String) : []
    const multiple = field.type === 'multi_select' || field.options.allowMultiple !== false
    if (!multiple) {
      return (
        <Select
          label={field.name}
          labelHidden
          value={selected[0] ?? ''}
          placeholder="Не выбрано"
          options={[{ value: '', label: '—' }, ...options.map(option => ({ value: option.id, label: option.title }))]}
          onValue={next => onChange(next ? [next] : [])}
        />
      )
    }
    return (
      <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-[var(--color-border-subtle)] p-2">
        {options.map(option => (
          <Checkbox
            key={option.id}
            label={option.title}
            checked={selected.includes(option.id)}
            onChecked={checked => onChange(checked ? [...selected, option.id] : selected.filter(item => item !== option.id))}
          />
        ))}
        {!options.length ? <p className="px-1 py-2 text-sm text-ink-muted">Вариантов пока нет.</p> : null}
      </div>
    )
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const zone = fieldTimeZone(field)
    const instant = dateInstant(value, zone)
    const wall = instant === null ? null : instantToWallClock(new Date(instant), zone)
    const dateValue = wall?.date ?? ''
    const timeValue = wall?.time ?? '12:00'
    if (field.type === 'date') {
      return (
        <DateField
          label={field.name}
          labelHidden
          id={id}
          value={dateValue}
          onValue={next => {
            if (!next) return onChange(null)
            const parsed = dateInstant(next, zone)
            onChange(parsed === null ? null : new Date(parsed).toISOString())
          }}
        />
      )
    }
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField
          label={field.name}
          labelHidden
          value={dateValue}
          onValue={next => {
            if (!next) return onChange(null)
            const parsed = dateInstant(`${next}T${timeValue}`, zone)
            onChange(parsed === null ? null : new Date(parsed).toISOString())
          }}
        />
        <TimeField
          label="Время"
          labelHidden
          value={timeValue}
          onValue={next => {
            if (!dateValue) return
            const parsed = dateInstant(`${dateValue}T${next}`, zone)
            onChange(parsed === null ? null : new Date(parsed).toISOString())
          }}
        />
      </div>
    )
  }
  if (field.type === 'long_text') {
    return (
      <textarea
        id={id}
        rows={4}
        className="w-full min-w-0 rounded-lg border border-[var(--color-border-subtle)] bg-surface px-3 py-2 text-sm outline-none focus:border-accent-400"
        value={value == null ? '' : String(value)}
        onChange={event => onChange(event.target.value)}
      />
    )
  }
  if (field.type === 'phone') {
    return (
      <TextField
        label={field.name}
        labelHidden
        id={id}
        type="tel"
        value={value == null ? '' : String(value)}
        onChange={event => onChange(event.target.value === '' ? null : event.target.value)}
        onBlur={event => {
          const next = event.target.value.trim()
          onChange(next ? formatPhone(next) : null)
        }}
      />
    )
  }
  if (field.type === 'number' && moneyField(field)) {
    return <MoneyPanelField id={id} label={field.name} value={value} onChange={onChange} />
  }
  return (
    <TextField
      label={field.name}
      labelHidden
      id={id}
      type={field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : 'text'}
      inputMode={field.type === 'number' ? 'decimal' : undefined}
      value={value == null ? '' : String(value)}
      onChange={event => onChange(event.target.value === '' ? null : event.target.value)}
    />
  )
}

function moneyField(field: Field): boolean {
  return field.type === 'number' && (field.options.format === 'currency' || builderV2IsMoneyFieldLabel(field.name))
}

/** Same grouped typing as the grid cell money editor (#92), with a ₽ suffix for the side panel. */
function MoneyPanelField({
  id, label, value, onChange,
}: {
  id: string
  label: string
  value: unknown
  onChange: (value: unknown) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(() => moneyDraftOf(value))

  useEffect(() => {
    if (document.activeElement === inputRef.current) return
    setText(moneyDraftOf(value))
  }, [value])

  return (
    <div className="flex min-h-[42px] items-center gap-2 rounded-[var(--sc-radius-md,10px)] border border-[var(--color-border-subtle)] bg-[var(--sc-bg-elevated,var(--color-surface))] px-3 tabular-nums focus-within:outline focus-within:outline-2 focus-within:outline-[var(--sc-accent)] focus-within:outline-offset-2">
      <input
        ref={inputRef as Ref<HTMLInputElement>}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] text-[var(--sc-text)] outline-none"
        value={text}
        onChange={event => {
          const next = builderV2MoneyInputChange(event.target.value, event.target.selectionStart ?? event.target.value.length)
          if (!next) return
          setText(next.text)
          if (!next.text) {
            onChange(null)
            return
          }
          const parsed = builderV2ParseMoneyInput(next.text)
          if (parsed !== null && !Number.isNaN(parsed)) onChange(parsed)
          requestAnimationFrame(() => {
            const el = inputRef.current
            if (el) el.setSelectionRange(next.caret, next.caret)
          })
        }}
        onBlur={() => {
          if (typeof value === 'number' && Number.isFinite(value)) setText(moneyDraftOf(value))
          else if (!text.trim()) {
            setText('')
            onChange(null)
          } else {
            const parsed = builderV2ParseMoneyInput(text)
            if (parsed !== null && !Number.isNaN(parsed)) {
              onChange(parsed)
              setText(moneyDraftOf(parsed))
            }
          }
        }}
      />
      <span aria-hidden className="shrink-0 text-sm text-[var(--color-ink-muted)]">₽</span>
    </div>
  )
}

function moneyDraftOf(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  // Keep two fraction digits so 1250000.5 reads as «1 250 000,50», matching grid display.
  const negative = value < 0
  const [whole = '0', fraction = '00'] = Math.abs(value).toFixed(2).split('.')
  const grouped = builderV2FormatMoneyGrouped(Number(whole)).replace(/^-/, '')
  return `${negative ? '-' : ''}${grouped},${fraction}`
}
