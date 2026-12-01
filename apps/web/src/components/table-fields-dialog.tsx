'use client'

import type { Field } from '@tableapp/schema'
import { FIELD_LABELS } from '@/lib/field-labels'
import { Button, Modal } from '@/components/ui'
import { FieldVisibilityEditor } from '@/components/views/view-controls'

export function TableFieldsDialog({
  open,
  fields,
  readOnly,
  hiddenFieldIds,
  onHiddenChange,
  onClose,
  onEdit,
  onAdd,
}: {
  open: boolean
  fields: Field[]
  readOnly: boolean
  hiddenFieldIds?: string[]
  onHiddenChange?: (hidden: string[]) => void
  onClose: () => void
  onEdit: (field: Field) => void
  onAdd: () => void
}) {
  return (
    <Modal
      title="Поля таблицы"
      open={open}
      onClose={onClose}
      size="lg"
      footer={(
        <>
          <Button type="button" variant="secondary" size="sm" onClick={onClose}>Отмена</Button>
          {!readOnly ? (
            <Button type="button" size="sm" onClick={() => { onClose(); onAdd() }}>Добавить поле</Button>
          ) : (
            <Button type="button" size="sm" onClick={onClose}>Готово</Button>
          )}
        </>
      )}
    >
      <ul className="space-y-2">
        {fields.map(field => (
          <li key={field.id} className="flex items-center justify-between gap-4 rounded-lg bg-[var(--color-surface-muted)] p-3">
            <div className="min-w-0">
              <p className="break-words text-sm font-medium">{field.name}</p>
              <p className="mt-1 text-xs text-ink-muted">{FIELD_LABELS[field.type]}</p>
            </div>
            {!readOnly ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-label={`Настроить поле «${field.name}»`}
                onClick={() => { onClose(); onEdit(field) }}
              >
                Настроить
              </Button>
            ) : null}
          </li>
        ))}
      </ul>

      {onHiddenChange ? (
        <section className="mt-6 border-t border-[var(--color-border-subtle)] pt-5" aria-labelledby="fields-visibility-heading">
          <h3 id="fields-visibility-heading" className="mb-3 text-sm font-medium">Видимость в таблице</h3>
          <FieldVisibilityEditor
            fields={fields}
            hiddenFieldIds={hiddenFieldIds ?? []}
            onChange={onHiddenChange}
          />
        </section>
      ) : null}
    </Modal>
  )
}
