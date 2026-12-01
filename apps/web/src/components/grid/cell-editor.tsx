'use client'

import { dateInstant, fieldTimeZone, instantToWallClock, type Attachment, type Field } from '@tableapp/schema'
import type { KeyboardEvent, Ref } from 'react'
import { useEffect, useRef, useState } from 'react'
import { FileUpload } from '@/components/file-upload'
import { Button, Checkbox, DateField, Select, TimeField } from '@/components/ui'
import { useUnsaved } from '@/lib/unsaved'

type EditorProps = {
  field: Field
  value: unknown
  /** Заголовки строк связанной таблицы: id -> как показать человеку. */
  relatedOptions?: { id: string; title: string }[]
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

const SHARED =
  'absolute inset-0 z-10 w-full border-2 border-accent-400 bg-surface px-2 py-1 text-sm outline-none'

const PANEL =
  'absolute left-0 top-0 z-20 min-w-48 max-h-48 overflow-y-auto rounded-lg border-2 border-accent-400 bg-surface p-2 shadow-lg'

function blurCommit(
  event: { currentTarget: HTMLElement; relatedTarget: EventTarget | null },
  commit: () => void,
) {
  if (!event.currentTarget.contains(event.relatedTarget as Node | null)) commit()
}

export function CellEditor({ field, value, relatedOptions, onCommit, onCancel }: EditorProps) {
  const [error, setError] = useState('')
  const [selectedValues, setSelectedValues] = useState<string[]>(Array.isArray(value) ? value.map(String) : [])
  const [draft, setDraft] = useState(() => {
    if (field.type === 'date') return toDateInput(value, false, fieldTimeZone(field))
    if (field.type === 'datetime') return toDateInput(value, true, fieldTimeZone(field))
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
    element?.focus()
    const focusable =
      inputRef.current
      ?? ref.current?.querySelector<HTMLElement>(
        'input:not([type="hidden"]),textarea,button,[role="checkbox"]',
      )
    focusable?.focus()
    if (focusable instanceof HTMLInputElement || focusable instanceof HTMLTextAreaElement) {
      focusable.select()
    }
  }, [])

  const commit = (navigate?: 'next' | 'previous' | 'below' | 'above' | 'save') => {
    if (field.type === 'multi_select' || (field.type === 'relation' && field.options.allowMultiple)) {
      return onCommit(selectedValues, navigate)
    }
    if (field.type === 'number') {
      // Ввод «1 234,50» должен приниматься так же, как «1234.50».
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
    // Загрузчику нужно место, поэтому он всплывает над ячейкой, а не втискивается в неё.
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
    const selectOptions = [
      { value: '', label: '—' },
      ...field.options.choices.map((choice) => ({ value: choice.id, label: choice.name })),
    ]
    return (
      <div
        ref={ref}
        tabIndex={-1}
        className={SHARED}
        onBlur={(event) => blurCommit(event, () => commit())}
        onKeyDown={handleKey}
      >
        <Select
          label={field.name}
          labelHidden
          value={draft}
          options={selectOptions}
          placeholder="—"
          onValue={(next) => setDraft(next)}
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
          value={draft}
          onValue={(next) => {
            setDraft(next)
            setError('')
          }}
        />
        {error ? (
          <span role="alert" className="mt-1 block text-xs text-red-700">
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