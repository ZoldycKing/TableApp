'use client'

import { PlusIcon, XIcon } from '@phosphor-icons/react'
import type { Field, FilterCondition, FilterGroup, FilterOp } from '@tableapp/schema'
import { isGroup, isUnary, newId, operatorsFor } from '@tableapp/schema'
import { Button, Select } from '@/components/ui'
import css from '@/components/ui/ui.module.css'
import { OP_LABELS } from '@/lib/field-labels'
import { FilterValueInput } from './filter-value-input'

type Props = {
  fields: Field[]
  group: FilterGroup
  onChange: (group: FilterGroup) => void
  onRemove?: () => void
  depth?: number
}

function newCondition(fields: Field[]): FilterCondition {
  const field = fields[0]
  const op = field ? (operatorsFor(field.type)[0] ?? 'is') : 'is'
  return { id: newId('filter'), fieldId: field?.id ?? '', op, value: null }
}

export function FilterBuilder({ fields, group, onChange, onRemove, depth = 0 }: Props) {
  const replace = (index: number, node: FilterCondition | FilterGroup) => {
    const conditions = [...group.conditions]
    conditions[index] = node
    onChange({ ...group, conditions })
  }

  const remove = (index: number) => {
    onChange({ ...group, conditions: group.conditions.filter((_, i) => i !== index) })
  }

  return (
    <div className={depth > 0 ? 'rounded-lg border border-[var(--color-border-subtle)] p-2' : ''}>
      {group.conditions.length === 0 ? (
        <p className="px-1 py-2 text-sm text-[var(--color-ink-muted)]">Условий нет — показаны все строки.</p>
      ) : null}

      <div className="space-y-2">
        {group.conditions.map((node, index) => (
          <div key={isGroup(node) ? node.id : node.id} className="flex flex-wrap items-center gap-2">
            <div className="flex h-9 w-16 shrink-0 items-center text-xs text-[var(--color-ink-muted)]">
              {index === 0 ? (
                'Где'
              ) : index === 1 ? (
                <Select
                  label="Связка условий"
                  labelHidden
                  compact
                  value={group.conjunction}
                  options={[
                    { value: 'and', label: 'и' },
                    { value: 'or', label: 'или' },
                  ]}
                  onValue={(value) => onChange({ ...group, conjunction: value as 'and' | 'or' })}
                />
              ) : (
                <span className="pl-1">{group.conjunction === 'and' ? 'и' : 'или'}</span>
              )}
            </div>

            {isGroup(node) ? (
              <div className="min-w-0 flex-1">
                <FilterBuilder
                  fields={fields}
                  group={node}
                  depth={depth + 1}
                  onChange={(next) => replace(index, next)}
                  onRemove={() => remove(index)}
                />
              </div>
            ) : (
              <ConditionRow
                fields={fields}
                condition={node}
                onChange={(next) => replace(index, next)}
                onRemove={() => remove(index)}
              />
            )}
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="inline-flex items-center gap-1.5"
          onClick={() =>
            onChange({ ...group, conditions: [...group.conditions, newCondition(fields)] })
          }
        >
          <PlusIcon size={14} aria-hidden />
          Условие
        </Button>
        {depth < 2 ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="inline-flex items-center gap-1.5"
            onClick={() =>
              onChange({
                ...group,
                conditions: [
                  ...group.conditions,
                  { id: newId('group'), conjunction: 'and', conditions: [newCondition(fields)] },
                ],
              })
            }
          >
            <PlusIcon size={14} aria-hidden />
            Группа условий
          </Button>
        ) : null}
        {onRemove ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            style={{ color: 'var(--sc-danger-text)' }}
            onClick={onRemove}
          >
            Удалить группу
          </Button>
        ) : null}
      </div>
    </div>
  )
}

function ConditionRow({
  fields,
  condition,
  onChange,
  onRemove,
}: {
  fields: Field[]
  condition: FilterCondition
  onChange: (condition: FilterCondition) => void
  onRemove: () => void
}) {
  const field = fields.find((f) => f.id === condition.fieldId)
  const operators = field ? operatorsFor(field.type) : []

  return (
    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
      <div className="min-w-[8rem] flex-1 basis-36">
        <Select
          label="Поле"
          labelHidden
          compact
          value={condition.fieldId}
          options={fields.map((f) => ({ value: f.id, label: f.name }))}
          onValue={(fieldId) => {
            const next = fields.find((f) => f.id === fieldId)
            const ops = next ? operatorsFor(next.type) : []
            const op = ops.includes(condition.op) ? condition.op : (ops[0] ?? 'is')
            onChange({ ...condition, fieldId, op, value: null })
          }}
        />
      </div>

      <div className="min-w-[7rem] flex-1 basis-28">
        <Select
          label="Оператор"
          labelHidden
          compact
          value={condition.op}
          options={operators.map((op) => ({ value: op, label: OP_LABELS[op] ?? op }))}
          onValue={(op) => onChange({ ...condition, op: op as FilterOp, value: null })}
        />
      </div>

      {isUnary(condition.op) ? null : (
        <div className="min-w-[8rem] flex-1 basis-36">
          <FilterValueInput
            field={field}
            op={condition.op}
            value={condition.value}
            onChange={(value) => onChange({ ...condition, value })}
          />
        </div>
      )}

      <button
        type="button"
        onClick={onRemove}
        aria-label="Удалить условие"
        title="Удалить условие"
        className={css.iconButton}
      >
        <XIcon size={16} aria-hidden />
      </button>
    </div>
  )
}
