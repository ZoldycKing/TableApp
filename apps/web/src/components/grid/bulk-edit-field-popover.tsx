'use client'

import { useEffect, useId, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconPlus, IconTrash } from '@tabler/icons-react'
import type { Field } from '@tableapp/schema'
import { Button, Select, ruPlural } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { useFloatingPanel } from '@/components/ui/floating-panel'
import ui from '@/components/ui/ui.module.css'
import { BULK_EDIT_MAX_FIELDS, bulkEditableFields, type BulkFieldPatch } from '@/lib/bulk-field-edit'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { BulkFieldValue } from './bulk-field-value'
import styles from './bulk-edit-field-popover.module.css'

export type BulkEditRow = { key: string; fieldId: string; value: unknown }

type Props = {
  open: boolean
  fields: readonly Field[]
  people?: WorkspacePerson[]
  relatedTitles?: Record<string, { id: string; title: string }[]>
  count: number
  trigger: RefObject<HTMLElement | null>
  onClose: () => void
  onApply: (patches: BulkFieldPatch[]) => void
}

function defaultValue(field: Field | undefined): unknown {
  if (!field) return null
  if (field.type === 'checkbox') return false
  if (field.type === 'member' || field.type === 'multi_select' || field.type === 'relation') return []
  return null
}

function emptyRow(fields: readonly Field[]): BulkEditRow {
  const first = bulkEditableFields(fields)[0]
  return {
    key: Math.random().toString(36).slice(2),
    fieldId: first?.id ?? '',
    value: defaultValue(first),
  }
}

export function BulkEditFieldPopover({
  open, fields, people = [], relatedTitles = {}, count, trigger, onClose, onApply,
}: Props) {
  const editable = bulkEditableFields(fields)
  const [rows, setRows] = useState<BulkEditRow[]>(() => [emptyRow(fields)])
  const { panel, style } = useFloatingPanel(open, trigger, 'top')
  useDismiss(open, [trigger, panel], onClose)
  const titleId = useId()

  useEffect(() => {
    if (open) setRows([emptyRow(fields)])
  }, [open, fields])

  if (!open || typeof document === 'undefined' || !editable.length) return null

  const used = new Set(rows.map(row => row.fieldId).filter(Boolean))
  const canAdd = rows.length < BULK_EDIT_MAX_FIELDS && rows.length < editable.length

  const fieldOptions = (currentId: string) =>
    editable
      .filter(field => field.id === currentId || !used.has(field.id))
      .map(field => ({ value: field.id, label: field.name }))

  const apply = () => {
    const patches: BulkFieldPatch[] = []
    for (const row of rows) {
      if (!row.fieldId) continue
      patches.push({ fieldId: row.fieldId, value: row.value })
    }
    if (!patches.length) return
    onApply(patches)
  }

  return createPortal(
    <div
      ref={panel as RefObject<HTMLDivElement>}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`${ui.panel} ${styles.panel}`}
      style={{ ...style, zIndex: 90 }}
    >
      <div className={styles.head}>
        <h2 id={titleId} className={styles.title}>Изменить поле</h2>
        <p className={styles.hint}>Значение применится к выбранным записям.</p>
      </div>
      <div className={styles.rows}>
        {rows.map((row, index) => {
          const field = editable.find(item => item.id === row.fieldId) ?? editable[0]!
          const related = field.type === 'relation'
            ? relatedTitles[field.options.tableId] ?? []
            : []
          return (
            <div key={row.key} className={styles.row}>
              <Select
                label={index === 0 ? 'Поле' : `Поле ${index + 1}`}
                compact
                value={row.fieldId || field.id}
                options={fieldOptions(row.fieldId || field.id)}
                onValue={next => {
                  const nextField = editable.find(item => item.id === next)
                  setRows(current => current.map(item => item.key === row.key
                    ? { ...item, fieldId: next, value: defaultValue(nextField) }
                    : item))
                }}
              />
              <div className={styles.value}>
                <span className={styles.valueLabel}>Значение</span>
                <BulkFieldValue
                  key={`${row.key}:${field.id}`}
                  field={field}
                  value={row.value}
                  people={people}
                  relatedOptions={related}
                  onChange={value => setRows(current => current.map(item => item.key === row.key ? { ...item, value } : item))}
                />
              </div>
              {rows.length > 1 ? (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label="Убрать поле"
                  onClick={() => setRows(current => current.filter(item => item.key !== row.key))}
                >
                  <IconTrash size={16} aria-hidden />
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
      {canAdd ? (
        <button
          type="button"
          className={styles.add}
          onClick={() => {
            const nextField = editable.find(field => !used.has(field.id))
            if (!nextField) return
            setRows(current => [
              ...current,
              {
                key: Math.random().toString(36).slice(2),
                fieldId: nextField.id,
                value: defaultValue(nextField),
              },
            ])
          }}
        >
          <IconPlus size={16} aria-hidden />
          Ещё поле
        </button>
      ) : null}
      <div className={styles.actions}>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>Отмена</Button>
        <Button type="button" size="sm" onClick={apply}>
          Применить к {count} {ruPlural(count, 'записи', 'записям', 'записям')}
        </Button>
      </div>
    </div>,
    document.body,
  )
}
