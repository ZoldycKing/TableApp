'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconDots, IconPencil, IconTrash, IconX } from '@tabler/icons-react'
import type { Field } from '@tableapp/schema'
import { Avatar, Select, Tooltip, ruPlural } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import ui from '@/components/ui/ui.module.css'
import { formatBulkSelectionLabel, type BulkFieldPatch } from '@/lib/bulk-field-edit'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { BulkEditFieldPopover } from './bulk-edit-field-popover'
import { ChoiceChip } from './cell-content'
import styles from './bulk-action-bar.module.css'

type Props = {
  count: number
  /** When set (filter/search active), count label becomes «Выбрано N из M». */
  matchedCount?: number | null
  fields: readonly Field[]
  statusField?: Field | null
  memberField?: Field | null
  people?: WorkspacePerson[]
  relatedTitles?: Record<string, { id: string; title: string }[]>
  onStatus?: (choiceId: string | null) => void
  onAssign?: (personId: string | null) => void
  onApplyFields: (patches: BulkFieldPatch[]) => void
  onDelete: () => void
  onClear: () => void
}

export function BulkActionBar({
  count,
  matchedCount = null,
  fields,
  statusField,
  memberField,
  people = [],
  relatedTitles = {},
  onStatus,
  onAssign,
  onApplyFields,
  onDelete,
  onClear,
}: Props) {
  const [mounted, setMounted] = useState(false)
  const [narrow, setNarrow] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const editTrigger = useRef<HTMLButtonElement>(null)
  const moreTrigger = useRef<HTMLButtonElement>(null)
  const morePanel = useRef<HTMLDivElement>(null)
  useDismiss(moreOpen, [moreTrigger, morePanel], () => setMoreOpen(false))

  useEffect(() => setMounted(true), [])
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const sync = () => setNarrow(mq.matches)
    sync()
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])

  if (!mounted || count <= 0) return null

  const statusChoices = statusField?.type === 'single_select' ? statusField.options.choices : []
  const members = people.map(person => ({ id: person.id, label: personLabel(person), person }))
  const statusPlaceholder = narrow ? 'Статус' : 'Изменить статус'
  const assignPlaceholder = narrow ? 'Кому' : 'Назначить'
  const countLabel = formatBulkSelectionLabel(
    count,
    matchedCount,
    ruPlural(count, 'строка', 'строки', 'строк'),
  )

  const statusControl = statusField && onStatus ? (
    <div className={styles.control}>
      <Select
        label="Изменить статус"
        labelHidden
        compact
        placeholder={statusPlaceholder}
        value="__none__"
        options={[
          { value: '__clear__', label: 'Без статуса' },
          ...statusChoices.map(choice => ({
            value: choice.id,
            label: choice.name,
            icon: <ChoiceChip name={choice.name} color={choice.color} />,
          })),
        ]}
        onValue={value => onStatus(value === '__clear__' ? null : value || null)}
      />
    </div>
  ) : null

  const assignControl = memberField && onAssign ? (
    <div className={styles.control}>
      <Select
        label="Назначить"
        labelHidden
        compact
        placeholder={assignPlaceholder}
        value="__none__"
        options={[
          { value: '__clear__', label: 'Снять назначение' },
          ...members.map(item => ({
            value: item.id,
            label: item.label,
            icon: <Avatar id={item.id} size={22} label={item.label} />,
          })),
        ]}
        onValue={value => onAssign(value === '__clear__' ? null : value || null)}
      />
    </div>
  ) : null

  const editButton = (
    <button
      ref={editTrigger}
      type="button"
      className={styles.edit}
      aria-expanded={editOpen}
      aria-haspopup="dialog"
      onClick={() => { setMoreOpen(false); setEditOpen(open => !open) }}
    >
      <IconPencil size={16} aria-hidden />
      <span className={styles.editLabel}>{narrow ? 'Поле' : 'Изменить поле'}</span>
    </button>
  )

  return createPortal(
    <>
      <div className={styles.bar} role="toolbar" aria-label="Массовые действия">
        <span className={styles.count}>{countLabel}</span>
        {narrow ? (
          <>
            {editButton}
            {(statusControl || assignControl) ? (
              <div className={styles.moreWrap}>
                <button
                  ref={moreTrigger}
                  type="button"
                  className={styles.more}
                  aria-expanded={moreOpen}
                  aria-haspopup="menu"
                  onClick={() => { setEditOpen(false); setMoreOpen(open => !open) }}
                >
                  <IconDots size={16} aria-hidden />
                  <span>Ещё</span>
                </button>
                {moreOpen ? (
                  <div ref={morePanel} role="menu" className={`${ui.panel} ${styles.morePanel}`}>
                    {statusControl}
                    {assignControl}
                  </div>
                ) : null}
              </div>
            ) : null}
          </>
        ) : (
          <>
            {statusControl}
            {assignControl}
            {editButton}
          </>
        )}
        <button
          type="button"
          className={styles.danger}
          aria-label="Удалить"
          title="Удалить"
          onClick={onDelete}
        >
          <IconTrash size={16} stroke={1.75} aria-hidden />
          <span className={styles.dangerLabel}>Удалить</span>
        </button>
        <Tooltip content="Снять выделение">
          <button type="button" className={styles.clear} aria-label="Снять выделение" title="Снять выделение" onClick={onClear}>
            <IconX size={16} aria-hidden />
          </button>
        </Tooltip>
      </div>
      <BulkEditFieldPopover
        open={editOpen}
        fields={fields}
        people={people}
        relatedTitles={relatedTitles}
        count={count}
        trigger={editTrigger}
        onClose={() => setEditOpen(false)}
        onApply={patches => {
          setEditOpen(false)
          onApplyFields(patches)
        }}
      />
    </>,
    document.body,
  )
}
