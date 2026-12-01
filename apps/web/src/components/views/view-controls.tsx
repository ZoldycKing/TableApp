'use client'

import type { Field, GroupBy, Sort } from '@tableapp/schema'
import { Checkbox, Select } from '@/components/ui'

/** Поля, по которым имеет смысл группировать: нужен конечный набор значений. */
const GROUPABLE = new Set([
  'single_select', 'multi_select', 'checkbox', 'text', 'email', 'phone',
  'member', 'created_by', 'updated_by', 'number', 'date',
])

const DIRECTION_OPTIONS = [
  { value: 'asc', label: 'по возрастанию' },
  { value: 'desc', label: 'по убыванию' },
]

export function SortEditor({
  fields,
  sorts,
  onChange,
}: {
  fields: Field[]
  sorts: Sort[]
  onChange: (sorts: Sort[]) => void
}) {
  const used = new Set(sorts.map((sort) => sort.fieldId))
  const available = fields.filter((field) => !used.has(field.id))

  return (
    <div className="space-y-2">
      {sorts.length === 0 ? (
        <p className="text-sm text-[var(--color-ink-muted)]">
          Без сортировки строки идут в ручном порядке.
        </p>
      ) : null}

      {sorts.map((sort, index) => (
        <div key={sort.fieldId} className="flex flex-wrap items-center gap-2">
          <span className="w-16 shrink-0 text-xs text-[var(--color-ink-muted)]">
            {index === 0 ? 'Сначала' : 'Затем'}
          </span>
          <Select
            label="Поле сортировки"
            labelHidden
            value={sort.fieldId}
            options={[fields.find((f) => f.id === sort.fieldId), ...available]
              .filter((field): field is Field => Boolean(field))
              .map((field) => ({ value: field.id, label: field.name }))}
            onValue={(fieldId) => {
              const next = [...sorts]
              next[index] = { ...sort, fieldId }
              onChange(next)
            }}
          />
          <Select
            label="Направление сортировки"
            labelHidden
            value={sort.direction}
            options={DIRECTION_OPTIONS}
            onValue={(direction) => {
              const next = [...sorts]
              next[index] = { ...sort, direction: direction as 'asc' | 'desc' }
              onChange(next)
            }}
          />
          <button
            type="button"
            onClick={() => onChange(sorts.filter((_, i) => i !== index))}
            className="rounded px-2 py-1 text-sm text-[var(--color-ink-muted)] hover:bg-red-50 hover:text-red-600"
          >
            ×
          </button>
        </div>
      ))}

      {available.length > 0 ? (
        <button
          type="button"
          onClick={() => onChange([...sorts, { fieldId: available[0]!.id, direction: 'asc' }])}
          className="rounded px-2 py-1 text-sm text-accent-700 hover:bg-accent-50"
        >
          + Сортировка
        </button>
      ) : null}
    </div>
  )
}

export function GroupEditor({
  fields,
  groupBy,
  onChange,
}: {
  fields: Field[]
  groupBy: GroupBy[]
  onChange: (groupBy: GroupBy[]) => void
}) {
  const candidates = fields.filter((field) => GROUPABLE.has(field.type))
  const used = new Set(groupBy.map((group) => group.fieldId))
  const available = candidates.filter((field) => !used.has(field.id))

  return (
    <div className="space-y-2">
      {groupBy.length === 0 ? (
        <p className="text-sm text-[var(--color-ink-muted)]">Группировка выключена.</p>
      ) : null}

      {groupBy.map((group, index) => (
        <div key={group.fieldId} className="flex flex-wrap items-center gap-2">
          <span className="w-16 shrink-0 text-xs text-[var(--color-ink-muted)]">
            {index === 0 ? 'По полю' : 'Затем'}
          </span>
          <Select
            label="Поле группировки"
            labelHidden
            value={group.fieldId}
            options={[candidates.find((f) => f.id === group.fieldId), ...available]
              .filter((field): field is Field => Boolean(field))
              .map((field) => ({ value: field.id, label: field.name }))}
            onValue={(fieldId) => {
              const next = [...groupBy]
              next[index] = { ...group, fieldId }
              onChange(next)
            }}
          />
          <Select
            label="Направление группировки"
            labelHidden
            value={group.direction}
            options={DIRECTION_OPTIONS}
            onValue={(direction) => {
              const next = [...groupBy]
              next[index] = { ...group, direction: direction as 'asc' | 'desc' }
              onChange(next)
            }}
          />
          <button
            type="button"
            onClick={() => onChange(groupBy.filter((_, i) => i !== index))}
            className="rounded px-2 py-1 text-sm text-[var(--color-ink-muted)] hover:bg-red-50 hover:text-red-600"
          >
            ×
          </button>
        </div>
      ))}

      {/* Больше трёх уровней вложенности читать невозможно. */}
      {available.length > 0 && groupBy.length < 3 ? (
        <button
          type="button"
          onClick={() => onChange([...groupBy, { fieldId: available[0]!.id, direction: 'asc' }])}
          className="rounded px-2 py-1 text-sm text-accent-700 hover:bg-accent-50"
        >
          + Группировка
        </button>
      ) : null}
    </div>
  )
}

export function FieldVisibilityEditor({
  fields,
  hiddenFieldIds,
  onChange,
}: {
  fields: Field[]
  hiddenFieldIds: string[]
  onChange: (hidden: string[]) => void
}) {
  const hidden = new Set(hiddenFieldIds)

  return (
    <div className="space-y-1">
      {fields.map((field) => (
        <Checkbox
          key={field.id}
          checked={!hidden.has(field.id)}
          onChecked={(checked) => {
            const next = new Set(hidden)
            if (checked) next.delete(field.id)
            else next.add(field.id)
            onChange([...next])
          }}
          label={field.name}
        />
      ))}
      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={() => onChange([])}
          className="rounded px-2 py-1 text-xs text-accent-700 hover:bg-accent-50"
        >
          Показать все
        </button>
        <button
          type="button"
          onClick={() => onChange(fields.slice(1).map((field) => field.id))}
          className="rounded px-2 py-1 text-xs text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-muted)]"
        >
          Скрыть все
        </button>
      </div>
    </div>
  )
}