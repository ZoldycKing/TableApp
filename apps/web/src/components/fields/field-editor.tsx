'use client'

import type { Field, FieldType } from '@tableapp/schema'
import { normalizeFieldOptions } from '@tableapp/schema'
import { useEffect, useState, useTransition } from 'react'
import { createFieldAction, deleteFieldAction, updateFieldAction } from '@/app/field-actions'
import { Button, Modal, Select } from '@/components/ui'
import { FIELD_LABELS } from '@/lib/field-labels'
import type { TableSummary } from '@/lib/queries'
import { ChoicesEditor, NumberOptions, RelationDerivedOptions, RelationOptions } from './field-options'
import { FormulaEditor } from './formula-editor'

/** Типы, которые можно выбрать руками. Системные поля создаются платформой. */
const SELECTABLE_TYPES: FieldType[] = [
  'text', 'long_text', 'number', 'date', 'datetime', 'checkbox',
  'single_select', 'multi_select', 'email', 'phone', 'url',
  'relation', 'formula', 'lookup', 'rollup', 'count',
]

const TYPE_GROUPS: { label: string; types: FieldType[] }[] = [
  { label: 'Основные', types: ['text', 'long_text', 'number', 'date', 'datetime', 'checkbox'] },
  { label: 'Выбор и контакты', types: ['single_select', 'multi_select', 'email', 'phone', 'url'] },
  { label: 'Связи и вычисления', types: ['relation', 'formula', 'lookup', 'rollup', 'count'] },
]

const TYPE_OPTIONS = TYPE_GROUPS.flatMap((group) =>
  group.types.map((candidate) => ({
    value: candidate,
    label: `${group.label} · ${FIELD_LABELS[candidate]}`,
  })),
)

type Props = {
  tableId: string
  field: Field | null
  fields: Field[]
  workspaceTables: TableSummary[]
  onClose: () => void
  onSaved: () => void
}

export function FieldEditor({ tableId, field, fields, workspaceTables, onClose, onSaved }: Props) {
  const [name, setName] = useState(field?.name ?? '')
  const [type, setType] = useState<FieldType>(field?.type ?? 'text')
  const [options, setOptions] = useState<Record<string, unknown>>(
    () => (field?.options as Record<string, unknown>) ?? normalizeFieldOptions('text'),
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  // Смена типа сбрасывает настройки: у числа и у связи нет ничего общего.
  useEffect(() => {
    if (field && type === field.type) {
      setOptions((field.options as Record<string, unknown>) ?? {})
      return
    }
    setOptions(normalizeFieldOptions(type))
  }, [type, field])

  const save = () => {
    setError(null)
    startTransition(async () => {
      const result = field
        ? await updateFieldAction(tableId, field.id, { name, type, options })
        : await createFieldAction(tableId, { name, type, options })
      if (result.ok) onSaved()
      else setError(result.error)
    })
  }

  const remove = () => {
    if (!field) return
    setError(null)
    startTransition(async () => {
      const result = await deleteFieldAction(tableId, field.id)
      if (result.ok) onSaved()
      else setError(result.error)
    })
  }

  const typeChanged = Boolean(field && field.type !== type)

  return (
    <Modal
      title={field ? 'Настройки поля' : 'Новое поле'}
      open
      onClose={onClose}
      size="lg"
      sheet
      footer={(
        <>
          <Button type="button" size="sm" onClick={save} disabled={pending || name.trim() === ''} loading={pending}>
            {pending ? 'Сохраняем…' : field ? 'Сохранить' : 'Создать поле'}
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Отмена
          </Button>
          {field ? (
            <Button type="button" variant="danger" size="sm" onClick={remove} disabled={pending}>
              Удалить
            </Button>
          ) : null}
        </>
      )}
    >
      <div className="space-y-4">
        <label className="space-y-1">
          <span className="block text-xs font-medium text-[var(--color-ink-muted)]">Название</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Например: Сумма заказа"
            className="w-full rounded border border-[var(--color-border-subtle)] px-2 py-1.5 text-sm outline-none focus:border-accent-400"
          />
        </label>

        <Select
          label="Тип"
          value={type}
          options={TYPE_OPTIONS}
          onValue={(value) => setType(value as FieldType)}
        />

        {typeChanged ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Тип меняется у существующего поля. Значения будут преобразованы, а то,
            что не переводится в новый тип, очистится.
          </p>
        ) : null}

        {type === 'number' ? <NumberOptions options={options} onChange={setOptions} /> : null}

        {type === 'single_select' || type === 'multi_select' ? (
          <ChoicesEditor
            choices={(options.choices as { id: string; name: string; color: string }[]) ?? []}
            onChange={(choices) => setOptions({ ...options, choices })}
          />
        ) : null}

        {type === 'relation' ? (
          <RelationOptions
            options={options}
            tables={workspaceTables}
            currentTableId={tableId}
            onChange={setOptions}
          />
        ) : null}

        {type === 'lookup' || type === 'rollup' || type === 'count' ? (
          <RelationDerivedOptions
            type={type}
            options={options}
            fields={fields}
            tables={workspaceTables}
            onChange={setOptions}
          />
        ) : null}

        {type === 'formula' ? (
          <FormulaEditor
            tableId={tableId}
            fieldId={field?.id ?? null}
            fields={fields}
            expression={String(options.expression ?? '')}
            onChange={(expression) => setOptions({ ...options, expression })}
          />
        ) : null}

        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  )
}

export { SELECTABLE_TYPES }
