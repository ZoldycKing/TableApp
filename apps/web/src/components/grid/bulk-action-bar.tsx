'use client'

import { createPortal } from 'react-dom'
import { IconTrash, IconX } from '@tabler/icons-react'
import type { Field } from '@tableapp/schema'
import { Button, Select, ruPlural } from '@/components/ui'
import { ChoiceChip } from './cell-content'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { Avatar } from '@/components/ui'
import styles from './bulk-action-bar.module.css'

type Props = {
  count: number
  statusField?: Field | null
  memberField?: Field | null
  people?: WorkspacePerson[]
  onStatus?: (choiceId: string | null) => void
  onAssign?: (personId: string | null) => void
  onDelete: () => void
  onClear: () => void
}

export function BulkActionBar({
  count, statusField, memberField, people = [], onStatus, onAssign, onDelete, onClear,
}: Props) {
  if (count <= 0 || typeof document === 'undefined') return null
  const statusChoices = statusField?.type === 'single_select' ? statusField.options.choices : []
  const members = people.map(person => ({ id: person.id, label: personLabel(person), person }))

  return createPortal(
    <div className={styles.bar} role="toolbar" aria-label="Массовые действия">
      <span className={styles.count}>Выбрано {count} {ruPlural(count, 'строка', 'строки', 'строк')}</span>
      {statusField && onStatus ? (
        <div className={styles.control}>
          <Select
            label="Изменить статус"
            labelHidden
            compact
            placeholder="Изменить статус"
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
      ) : null}
      {memberField && onAssign ? (
        <div className={styles.control}>
          <Select
            label="Назначить"
            labelHidden
            compact
            placeholder="Назначить"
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
      ) : null}
      <Button type="button" variant="secondary" size="sm" onClick={onDelete} className={styles.danger}>
        <IconTrash size={16} aria-hidden />
        Удалить
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onClear} aria-label="Снять выделение">
        <IconX size={16} aria-hidden />
        Снять выделение
      </Button>
    </div>,
    document.body,
  )
}
