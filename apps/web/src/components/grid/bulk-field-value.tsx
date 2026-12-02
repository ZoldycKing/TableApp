'use client'

import { formatPhone } from '@tableapp/import'
import { dateInstant, fieldTimeZone, instantToWallClock, type Field } from '@tableapp/schema'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Avatar, Checkbox, DateField, Select, TextField, TimeField } from '@/components/ui'
import {
  builderV2FormatMoneyGrouped,
  builderV2IsMoneyFieldLabel,
  builderV2MoneyInputChange,
  builderV2ParseMoneyInput,
} from '@/lib/builder-v2-money'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { ChoiceChip } from './cell-content'

function moneyField(field: Field): boolean {
  return field.type === 'number' && (field.options.format === 'currency' || builderV2IsMoneyFieldLabel(field.name))
}

function toDateInput(value: unknown, withTime: boolean, zone: string): string {
  if (!value) return ''
  const instant = dateInstant(value, zone)
  const wall = instant === null ? null : instantToWallClock(new Date(instant), zone)
  if (!wall) return ''
  return withTime ? `${wall.date}T${wall.time}` : wall.date
}

function fromDateInput(draft: string, zone: string): string | null {
  const instant = dateInstant(draft, zone)
  return instant === null ? null : new Date(instant).toISOString()
}

function splitDateTimeDraft(draft: string): { date: string; time: string } {
  const match = /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}:\d{2}))?/.exec(draft)
  return { date: match?.[1] ?? '', time: match?.[2] ?? '12:00' }
}

type Props = {
  field: Field
  value: unknown
  people?: WorkspacePerson[]
  relatedOptions?: { id: string; title: string }[]
  onChange: (value: unknown) => void
}

/** Controlled value editor for the bulk “Изменить поле” popover (same types as the grid). */
export function BulkFieldValue({ field, value, people = [], relatedOptions = [], onChange }: Props) {
  const zone = fieldTimeZone(field)
  const [text, setText] = useState(() => {
    if (field.type === 'date') return toDateInput(value, false, zone)
    if (field.type === 'datetime') return toDateInput(value, true, zone)
    if (moneyField(field)) {
      const n = typeof value === 'number' ? value : value == null || value === '' ? null : Number(value)
      return n == null || !Number.isFinite(n) ? '' : builderV2FormatMoneyGrouped(n)
    }
    if (field.type === 'checkbox') return ''
    if (Array.isArray(value)) return ''
    return value == null ? '' : String(value)
  })

  const multi = useMemo(
    () => (Array.isArray(value) ? value.map(String) : []),
    [value],
  )

  if (field.type === 'checkbox') {
    return (
      <Checkbox
        label={field.name}
        checked={value === true}
        onChecked={checked => onChange(checked)}
      />
    )
  }

  if (field.type === 'member' || (field.type === 'email' && people.length > 0)) {
    const asMember = field.type === 'member'
    const currentId = asMember
      ? (multi[0] ?? '')
      : (people.find(person => person.email.toLowerCase() === String(value ?? '').toLowerCase())?.id ?? '')
    const options = [
      { value: '', label: 'Не назначен', icon: undefined as ReactNode },
      ...people.map(person => ({
        value: person.id,
        label: personLabel(person),
        icon: <Avatar id={person.id} size={20} label={personLabel(person)} />,
      })),
    ]
    return (
      <Select
        label={field.name}
        labelHidden
        compact
        value={currentId}
        options={options}
        placeholder="Не назначен"
        onValue={next => {
          if (asMember) onChange(next ? [next] : [])
          else {
            const person = people.find(item => item.id === next)
            onChange(person ? person.email : null)
          }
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
        compact
        value={typeof value === 'string' ? value : ''}
        placeholder="Без значения"
        leading={current ? <ChoiceChip name={current.name} color={current.color} /> : undefined}
        options={[
          { value: '', label: 'Без значения' },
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

  if (field.type === 'multi_select') {
    return (
      <div role="group" aria-label={field.name} className="grid gap-1">
        {field.options.choices.map(choice => (
          <Checkbox
            key={choice.id}
            label={choice.name}
            checked={multi.includes(choice.id)}
            onChecked={checked => {
              const next = checked ? [...multi, choice.id] : multi.filter(id => id !== choice.id)
              onChange(next)
            }}
          />
        ))}
      </div>
    )
  }

  if (field.type === 'relation') {
    if (!field.options.allowMultiple) {
      return (
        <Select
          label={field.name}
          labelHidden
          compact
          value={multi[0] ?? ''}
          placeholder="—"
          options={[
            { value: '', label: '—' },
            ...relatedOptions.map(option => ({ value: option.id, label: option.title })),
          ]}
          onValue={next => onChange(next ? [next] : [])}
        />
      )
    }
    return (
      <div role="group" aria-label={field.name} className="grid gap-1">
        {relatedOptions.map(option => (
          <Checkbox
            key={option.id}
            label={option.title}
            checked={multi.includes(option.id)}
            onChecked={checked => {
              const next = checked ? [...multi, option.id] : multi.filter(id => id !== option.id)
              onChange(next)
            }}
          />
        ))}
      </div>
    )
  }

  if (field.type === 'date') {
    return (
      <DateField
        label={field.name}
        labelHidden
        value={text}
        className="min-w-0 w-full"
        onValue={next => {
          setText(next)
          if (!next) onChange(null)
          else {
            const parsed = fromDateInput(next, zone)
            if (parsed !== null) onChange(parsed)
          }
        }}
      />
    )
  }

  if (field.type === 'datetime') {
    const { date: datePart, time: timePart } = splitDateTimeDraft(text)
    return (
      <div className="grid gap-2">
        <DateField
          label={`${field.name}: дата`}
          labelHidden
          value={datePart}
          className="min-w-0 w-full"
          onValue={next => {
            const draft = next ? `${next}T${timePart}` : ''
            setText(draft)
            if (!next) onChange(null)
            else {
              const parsed = fromDateInput(draft, zone)
              if (parsed !== null) onChange(parsed)
            }
          }}
        />
        <TimeField
          label={`${field.name}: время`}
          labelHidden
          value={timePart}
          onValue={next => {
            const draft = datePart ? `${datePart}T${next || '12:00'}` : ''
            setText(draft)
            if (!datePart) return
            const parsed = fromDateInput(draft, zone)
            if (parsed !== null) onChange(parsed)
          }}
        />
      </div>
    )
  }

  if (field.type === 'number' && moneyField(field)) {
    return (
      <TextField
        label={field.name}
        labelHidden
        inputMode="decimal"
        value={text}
        placeholder="0,00"
        onChange={event => {
          const next = builderV2MoneyInputChange(
            event.target.value,
            event.target.selectionStart ?? event.target.value.length,
          )
          if (!next) return
          setText(next.text)
          if (next.text.trim() === '') onChange(null)
          else {
            const parsed = builderV2ParseMoneyInput(next.text)
            if (parsed !== null) onChange(parsed)
          }
        }}
      />
    )
  }

  if (field.type === 'long_text') {
    return (
      <label className="grid gap-1 text-sm">
        <span className="sr-only">{field.name}</span>
        <textarea
          value={text}
          rows={3}
          className="min-h-20 w-full rounded-[var(--sc-radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-accent-400"
          onChange={event => {
            setText(event.target.value)
            onChange(event.target.value === '' ? null : event.target.value)
          }}
        />
      </label>
    )
  }

  return (
    <TextField
      label={field.name}
      labelHidden
      type={field.type === 'number' ? 'text' : field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : 'text'}
      inputMode={field.type === 'number' || field.type === 'phone' ? 'decimal' : undefined}
      value={text}
      onChange={event => {
        const next = event.target.value
        setText(next)
        if (field.type === 'number') {
          const normalized = next.trim().replace(/\s/g, '').replace(',', '.')
          if (normalized === '') onChange(null)
          else {
            const parsed = Number(normalized)
            if (Number.isFinite(parsed)) onChange(parsed)
          }
          return
        }
        if (field.type === 'phone') {
          onChange(next.trim() ? formatPhone(next.trim()) : null)
          return
        }
        onChange(next === '' ? null : next)
      }}
    />
  )
}
