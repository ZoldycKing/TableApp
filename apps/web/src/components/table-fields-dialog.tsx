'use client'

import type { Field } from '@tableapp/schema'
import { FIELD_LABELS } from '@/lib/field-labels'
import { Button, Modal } from '@/components/ui'

export function TableFieldsDialog({ open, fields, readOnly, onClose, onEdit, onAdd }: { open:boolean; fields:Field[]; readOnly:boolean; onClose:()=>void; onEdit:(field:Field)=>void; onAdd:()=>void }) {
  return (
    <Modal
      title="Поля таблицы"
      open={open}
      onClose={onClose}
      size="lg"
      footer={!readOnly ? <Button type="button" size="sm" onClick={() => { onClose(); onAdd() }}>Добавить поле</Button> : undefined}
    >
      <ul className="space-y-2">
        {fields.map(field => (
          <li key={field.id} className="flex items-center justify-between gap-4 rounded-lg bg-sand-50 p-3">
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
    </Modal>
  )
}
