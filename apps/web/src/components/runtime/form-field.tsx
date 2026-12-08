'use client'

import { dateInstant, fieldTimeZone, instantToWallClock, type Attachment, type Field } from '@tableapp/schema'
import { FileUpload } from '@/components/file-upload'
import { DateField, TimeField } from '@/components/ui/pickers'
import { Select } from '@/components/ui/select'

/*
 * Поле ввода в приложении крупнее, чем в таблице: сюда чаще тычут пальцем,
 * а не мышью, и на телефоне поле ниже 44 точек промахивается.
 */
const INPUT =
  'min-h-11 w-full rounded-xl border border-sand-300 bg-surface px-3.5 py-2.5 text-base @min-[640px]:text-[15px] outline-none transition-colors placeholder:text-ink-muted focus:border-accent-400 focus:ring-4 focus:ring-accent-400/15'

function wallParts(value: unknown, zone: string): { date: string; time: string } {
  if (!value) return { date: '', time: '' }
  const instant = dateInstant(value, zone)
  const wall = instant === null ? null : instantToWallClock(new Date(instant), zone)
  return wall ? { date: wall.date, time: wall.time.slice(0, 5) } : { date: '', time: '' }
}

function commitWall(date: string, time: string | undefined, zone: string, onChange: (value: unknown) => void) {
  if (!date) return onChange(null)
  const raw = time ? `${date}T${time}` : date
  const instant = dateInstant(raw, zone)
  onChange(instant === null ? null : new Date(instant).toISOString())
}

/** Поле формы в приложении. Значения хранятся в том же виде, что и в таблице. */
export function FormFieldInput({
  field,
  value,
  required,
  placeholder,
  relatedOptions,
  appId,
  disabled,
  onChange,
  onBusyChange,
}: {
  field: Field
  value: unknown
  required: boolean
  placeholder: string | null
  relatedOptions: { id: string; title: string }[]
  /** Нужен, чтобы загрузка файла от пользователя приложения попала в нужный воркспейс. */
  appId?: string
  disabled?: boolean
  onChange: (value: unknown) => void
  onBusyChange?: (busy: boolean) => void
}) {
  switch (field.type) {
    case 'attachment':
    case 'image':
      return (
        <FileUpload
          value={Array.isArray(value) ? (value as Attachment[]) : []}
          maxCount={field.options.maxCount}
          appId={appId}
          disabled={disabled}
          onChange={onChange}
          onBusyChange={onBusyChange}
        />
      )

    case 'long_text':
      return (
        <textarea
          rows={3}
          required={required}
          value={value === null || value === undefined ? '' : String(value)}
          placeholder={placeholder ?? ''}
          onChange={(event) => onChange(event.target.value || null)}
          className={INPUT}
        />
      )

    case 'checkbox':
      return (
        <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-sand-300 bg-surface px-3.5 py-2.5 text-[15px] transition-colors hover:border-ink/20">
          <input
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(event.target.checked)}
            className="size-4 accent-[var(--sc-accent-hover)]"
          />
          <span className="text-ink-soft">{Boolean(value) ? 'Да' : 'Нет'}</span>
        </label>
      )

    case 'number':
      return (
        <div className="space-y-1">
        <input
          type="text"
          inputMode="decimal"
          required={required}
          value={value === null || value === undefined ? '' : String(value)}
          placeholder={placeholder ?? ''}
          onChange={(event) => {
            const raw = event.target.value.trim().replace(/\s/g, '').replace(',', '.')
            if (raw === '') return onChange(null)
            const parsed = Number(raw)
            onChange(Number.isFinite(parsed) ? parsed : null)
          }}
          className={INPUT}
        />
        {field.options.initialFrom ? <p className="text-xs text-ink-muted">Оставьте пустым — при сохранении подставится цена выбранной услуги. Сохранённая цена не зависит от изменений прайса.</p> : null}
        </div>
      )

    case 'date': {
      const zone = fieldTimeZone(field)
      const { date } = wallParts(value, zone)
      return (
        <DateField
          label={field.name}
          labelHidden
          required={required}
          disabled={disabled}
          value={date}
          onValue={next => commitWall(next, undefined, zone, onChange)}
        />
      )
    }

    case 'datetime': {
      const zone = fieldTimeZone(field)
      const { date, time } = wallParts(value, zone)
      return (
        <div className="space-y-2">
          <DateField
            label={`${field.name}: дата`}
            labelHidden
            required={required}
            disabled={disabled}
            value={date}
            onValue={next => commitWall(next, time || '00:00', zone, onChange)}
          />
          <TimeField
            label={`${field.name}: время`}
            labelHidden
            disabled={disabled}
            value={time}
            onValue={next => commitWall(date, next, zone, onChange)}
          />
          <p className="text-xs text-ink-muted">Часовой пояс: {zone}</p>
        </div>
      )
    }

    case 'single_select':
      return (
        <Select
          label={field.name}
          labelHidden
          disabled={disabled}
          value={typeof value === 'string' ? value : ''}
          placeholder="— не выбрано —"
          options={field.options.choices.map(choice => ({ value: choice.id, label: choice.name }))}
          onValue={next => onChange(next || null)}
        />
      )

    case 'multi_select': {
      const selected = new Set(Array.isArray(value) ? value.map(String) : [])
      return (
        <div className="flex flex-wrap gap-1.5">
          {field.options.choices.map((choice) => {
            const active = selected.has(choice.id)
            return (
              <button
                key={choice.id}
                type="button"
                onClick={() => {
                  const next = new Set(selected)
                  if (active) next.delete(choice.id)
                  else next.add(choice.id)
                  onChange([...next])
                }}
                className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                  active ? 'border-accent-400 bg-accent-50 text-accent-700' : 'border-[var(--color-border-subtle)]'
                }`}
              >
                {choice.name}
              </button>
            )
          })}
        </div>
      )
    }

    case 'relation': {
      const selected = Array.isArray(value) ? value.map(String) : []
      if (!field.options.allowMultiple) {
        return (
          <Select
            label={field.name}
            labelHidden
            disabled={disabled}
            value={selected[0] ?? ''}
            placeholder="— не выбрано —"
            options={relatedOptions.map(option => ({ value: option.id, label: option.title }))}
            onValue={next => onChange(next ? [next] : [])}
          />
        )
      }
      const picked = new Set(selected)
      return (
        <div className="flex flex-wrap gap-1.5">
          {relatedOptions.map(option => {
            const active = picked.has(option.id)
            return (
              <button
                key={option.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const next = new Set(picked)
                  if (active) next.delete(option.id)
                  else next.add(option.id)
                  onChange([...next])
                }}
                className={`rounded-full border px-3.5 py-1.5 text-sm transition-colors ${
                  active ? 'border-accent-400 bg-accent-50 text-accent-700' : 'border-[var(--color-border-subtle)]'
                }`}
              >
                {option.title}
              </button>
            )
          })}
        </div>
      )
    }

    default:
      return (
        <input
          type={field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : field.type === 'phone' ? 'tel' : 'text'}
          required={required}
          value={value === null || value === undefined ? '' : String(value)}
          placeholder={placeholder ?? ''}
          onChange={(event) => onChange(event.target.value || null)}
          className={INPUT}
        />
      )
  }
}
