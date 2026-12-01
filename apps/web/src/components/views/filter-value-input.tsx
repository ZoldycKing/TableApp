'use client'

import type { Field, FilterOp } from '@tableapp/schema'
import { DateField, Select } from '@/components/ui'

const SET_OPS: FilterOp[] = ['is_any_of', 'is_none_of', 'has_any_of', 'has_all_of', 'has_none_of', 'is_exactly']

const INPUT_CLASS =
  'box-border min-h-9 w-full min-w-0 rounded-[var(--sc-radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-sm outline-none focus:border-accent-400'

/** Поле ввода операнда подбирается по типу поля и выбранному оператору. */
export function FilterValueInput({
  field,
  op,
  value,
  onChange,
}: {
  field: Field | undefined
  op: FilterOp
  value: unknown
  onChange: (value: unknown) => void
}) {
  if (!field) return null

  const hasChoices = field.type === 'single_select' || field.type === 'multi_select'

  if (hasChoices) {
    const choices = field.options.choices
    if (SET_OPS.includes(op)) {
      const selected = new Set(Array.isArray(value) ? value.map(String) : [])
      return (
        <div className="flex flex-wrap gap-1">
          {choices.map((choice) => {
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
                className={`rounded-full border px-2 py-0.5 text-xs ${
                  active
                    ? 'border-accent-400 bg-accent-50 text-accent-700'
                    : 'border-[var(--color-border-subtle)] text-[var(--color-ink-muted)]'
                }`}
              >
                {choice.name}
              </button>
            )
          })}
        </div>
      )
    }
    return (
        <Select
          label="Значение"
          labelHidden
          compact
          value={typeof value === 'string' ? value : ''}
          placeholder="—"
          options={[
            { value: '', label: '—' },
            ...choices.map((choice) => ({ value: choice.id, label: choice.name })),
          ]}
          onValue={(next) => onChange(next || null)}
        />
    )
  }

  if (field.type === 'checkbox') {
    return (
      <Select
        label="Значение"
        labelHidden
        compact
        value={value === true ? 'true' : 'false'}
        options={[
          { value: 'true', label: 'отмечено' },
          { value: 'false', label: 'не отмечено' },
        ]}
        onValue={(next) => onChange(next === 'true')}
      />
    )
  }

  const isDate =
    field.type === 'date' || field.type === 'datetime' ||
    field.type === 'created_time' || field.type === 'updated_time'

  if (isDate) {
    const asDate = typeof value === 'string' && value ? value.slice(0, 10) : ''
    return (
      <DateField
        label="Дата"
        labelHidden
        value={asDate}
        onValue={(iso) => onChange(iso ? new Date(iso).toISOString() : null)}
        className="min-w-36"
      />
    )
  }

  const numeric = field.type === 'number' || field.type === 'rollup' || field.type === 'count'

  return (
    <input
      type={numeric ? 'number' : 'text'}
      value={value === null || value === undefined ? '' : String(value)}
      onChange={(event) => {
        const raw = event.target.value
        if (raw === '') return onChange(null)
        onChange(numeric ? Number(raw) : raw)
      }}
      placeholder="значение"
      className={INPUT_CLASS}
    />
  )
}