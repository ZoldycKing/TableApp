'use client'

import {
  CalendarBlankIcon,
  CalculatorIcon,
  CheckSquareIcon,
  ClockIcon,
  EnvelopeSimpleIcon,
  HashIcon,
  LinkSimpleIcon,
  ListBulletsIcon,
  ListChecksIcon,
  PhoneIcon,
  TextTIcon,
  TextAlignLeftIcon,
} from '@phosphor-icons/react'
import type { Field, FieldType } from '@tableapp/schema'
import { normalizeFieldOptions } from '@tableapp/schema'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { createFieldAction, deleteFieldAction, updateFieldAction } from '@/app/field-actions'
import { Button, Modal, Select, TextField } from '@/components/ui'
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

const TYPE_OPTIONS = SELECTABLE_TYPES.map((candidate) => ({
  value: candidate,
  label: FIELD_LABELS[candidate],
}))

const TYPE_ICONS: Partial<Record<FieldType, ReactNode>> = {
  text: <TextTIcon size={16} aria-hidden />,
  long_text: <TextAlignLeftIcon size={16} aria-hidden />,
  number: <HashIcon size={16} aria-hidden />,
  date: <CalendarBlankIcon size={16} aria-hidden />,
  datetime: <ClockIcon size={16} aria-hidden />,
  checkbox: <CheckSquareIcon size={16} aria-hidden />,
  single_select: <ListBulletsIcon size={16} aria-hidden />,
  multi_select: <ListChecksIcon size={16} aria-hidden />,
  email: <EnvelopeSimpleIcon size={16} aria-hidden />,
  phone: <PhoneIcon size={16} aria-hidden />,
  url: <LinkSimpleIcon size={16} aria-hidden />,
  relation: <LinkSimpleIcon size={16} aria-hidden />,
  formula: <CalculatorIcon size={16} aria-hidden />,
  lookup: <LinkSimpleIcon size={16} aria-hidden />,
  rollup: <CalculatorIcon size={16} aria-hidden />,
  count: <HashIcon size={16} aria-hidden />,
}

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
          {field ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={pending}
              onClick={remove}
              className="mr-auto text-[var(--sc-danger-text)]"
            >
              Удалить
            </Button>
          ) : <span className="mr-auto" />}
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>
            Отмена
          </Button>
          <Button type="button" size="sm" onClick={save} disabled={pending || name.trim() === ''} loading={pending}>
            {pending ? 'Сохраняем…' : field ? 'Сохранить' : 'Создать поле'}
          </Button>
        </>
      )}
    >
      <div className="space-y-4">
        <TextField
          label="Название"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Например: Сумма заказа"
        />

        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label="Тип"
              value={type}
              options={TYPE_OPTIONS}
              onValue={(value) => setType(value as FieldType)}
            />
          </div>
          <span
            className="mb-1 inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--sc-radius-md)] border border-[var(--color-border)] text-[var(--color-ink-muted)]"
            aria-hidden
          >
            {TYPE_ICONS[type] ?? <TextTIcon size={16} />}
          </span>
        </div>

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
