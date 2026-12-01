'use client'

import type { Field, FieldType, RollupFn } from '@tableapp/schema'
import { COLORS, newId } from '@tableapp/schema'
import { Checkbox, Select } from '@/components/ui'
import { CHOICE_COLORS } from '@/components/views/card'
import type { TableSummary } from '@/lib/queries'

const INPUT =
  'w-full rounded border border-[var(--color-border-subtle)] px-2 py-1.5 text-sm outline-none focus:border-accent-500'
const LABEL = 'block text-xs font-medium text-[var(--color-ink-muted)]'

const NUMBER_FORMAT_OPTIONS = [
  { value: 'plain', label: 'обычное число' },
  { value: 'currency', label: 'деньги' },
  { value: 'percent', label: 'проценты' },
]

const COLOR_OPTIONS = COLORS.map((color) => ({ value: color, label: color }))

type Choice = { id: string; name: string; color: string }

export function ChoicesEditor({
  choices,
  onChange,
}: {
  choices: Choice[]
  onChange: (choices: Choice[]) => void
}) {
  const palette = COLORS.filter((color) => color !== 'gray')

  return (
    <div className="space-y-1.5">
      <span className={LABEL}>Варианты</span>
      {choices.map((choice, index) => (
        <div key={choice.id} className="flex items-center gap-1.5">
          <div
            className={`w-24 shrink-0 rounded ${CHOICE_COLORS[choice.color] ?? CHOICE_COLORS.gray}`}
          >
            <Select
              label={`Цвет варианта ${index + 1}`}
              labelHidden
              value={choice.color}
              options={COLOR_OPTIONS}
              onValue={(color) => {
                const next = [...choices]
                next[index] = { ...choice, color }
                onChange(next)
              }}
            />
          </div>
          <input
            value={choice.name}
            onChange={(event) => {
              const next = [...choices]
              next[index] = { ...choice, name: event.target.value }
              onChange(next)
            }}
            className={INPUT}
          />
          <button
            type="button"
            onClick={() => onChange(choices.filter((_, i) => i !== index))}
            className="rounded px-2 py-1 text-sm text-[var(--color-ink-muted)] hover:bg-red-50 hover:text-red-600"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() =>
          onChange([
            ...choices,
            { id: newId('choice'), name: '', color: palette[choices.length % palette.length]! },
          ])
        }
        className="rounded px-2 py-1 text-sm text-accent-700 hover:bg-accent-50"
      >
        + Вариант
      </button>
    </div>
  )
}

export function NumberOptions({
  options,
  onChange,
}: {
  options: Record<string, unknown>
  onChange: (options: Record<string, unknown>) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="space-y-1">
        <span className={LABEL}>Формат</span>
        <Select
          label="Формат числа"
          labelHidden
          value={String(options.format ?? 'plain')}
          options={NUMBER_FORMAT_OPTIONS}
          onValue={(format) => onChange({ ...options, format })}
        />
      </div>
      <label className="space-y-1">
        <span className={LABEL}>Знаков после запятой</span>
        <input
          type="number"
          min={0}
          max={8}
          value={Number(options.precision ?? 0)}
          onChange={(event) => onChange({ ...options, precision: Number(event.target.value) })}
          className={INPUT}
        />
      </label>
    </div>
  )
}

export function RelationOptions({
  options,
  tables,
  currentTableId,
  onChange,
}: {
  options: Record<string, unknown>
  tables: TableSummary[]
  currentTableId: string
  onChange: (options: Record<string, unknown>) => void
}) {
  const tableOptions = [
    { value: '', label: '— выберите таблицу —' },
    ...tables.map((table) => ({
      value: table.id,
      label: `${table.name}${table.id === currentTableId ? ' (эта же)' : ''}`,
    })),
  ]

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <span className={LABEL}>Таблица</span>
        <Select
          label="Таблица связи"
          labelHidden
          value={String(options.tableId ?? '')}
          options={tableOptions}
          placeholder="— выберите таблицу —"
          onValue={(tableId) => onChange({ ...options, tableId })}
        />
      </div>
      <Checkbox
        checked={Boolean(options.allowMultiple)}
        onChecked={(allowMultiple) => onChange({ ...options, allowMultiple })}
        label="Можно выбрать несколько строк"
      />
    </div>
  )
}

const ROLLUP_LABELS: Record<RollupFn, string> = {
  sum: 'сумма',
  count: 'количество',
  min: 'минимум',
  max: 'максимум',
  avg: 'среднее',
  and: 'все отмечены',
  or: 'хотя бы один отмечен',
  concat: 'перечислить через запятую',
}

const ROLLUP_OPTIONS = (Object.keys(ROLLUP_LABELS) as RollupFn[]).map((fn) => ({
  value: fn,
  label: ROLLUP_LABELS[fn],
}))

/** Настройки Lookup, Rollup и количества связей: все три опираются на поле связи. */
export function RelationDerivedOptions({
  type,
  options,
  fields,
  tables,
  onChange,
}: {
  type: FieldType
  options: Record<string, unknown>
  fields: Field[]
  tables: TableSummary[]
  onChange: (options: Record<string, unknown>) => void
}) {
  const relations = fields.filter(
    (field): field is Extract<Field, { type: 'relation' }> => field.type === 'relation',
  )
  const relation = relations.find((field) => field.id === options.relationFieldId)
  const targetTable = relation ? tables.find((table) => table.id === relation.options.tableId) : undefined
  const targetFields = (targetTable?.fields ?? []).filter((field) => field.type !== 'relation')

  if (relations.length === 0) {
    return (
      <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
        Сначала добавьте в таблицу поле типа «Связь» — без него брать значения неоткуда.
      </p>
    )
  }

  const relationOptions = [
    { value: '', label: '— выберите связь —' },
    ...relations.map((field) => ({ value: field.id, label: field.name })),
  ]

  const targetFieldOptions = [
    { value: '', label: '— выберите поле —' },
    ...targetFields.map((field) => ({ value: field.id, label: field.name })),
  ]

  return (
    <div className="space-y-2">
      <div className="space-y-1">
        <span className={LABEL}>Через поле связи</span>
        <Select
          label="Поле связи"
          labelHidden
          value={String(options.relationFieldId ?? '')}
          options={relationOptions}
          placeholder="— выберите связь —"
          onValue={(relationFieldId) =>
            onChange({ ...options, relationFieldId, targetFieldId: '' })
          }
        />
      </div>

      {type !== 'count' ? (
        <div className="space-y-1">
          <span className={LABEL}>
            Поле в таблице {targetTable ? `«${targetTable.name}»` : 'связи'}
          </span>
          <Select
            label="Поле в связанной таблице"
            labelHidden
            value={String(options.targetFieldId ?? '')}
            options={targetFieldOptions}
            placeholder="— выберите поле —"
            disabled={!relation}
            onValue={(targetFieldId) => onChange({ ...options, targetFieldId })}
          />
        </div>
      ) : null}

      {type === 'rollup' ? (
        <div className="space-y-1">
          <span className={LABEL}>Что посчитать</span>
          <Select
            label="Функция свёртки"
            labelHidden
            value={String(options.fn ?? 'sum')}
            options={ROLLUP_OPTIONS}
            onValue={(fn) => onChange({ ...options, fn })}
          />
        </div>
      ) : null}
    </div>
  )
}