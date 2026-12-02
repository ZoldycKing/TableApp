'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconTrash, IconX } from '@tabler/icons-react'
import type { Field } from '@tableapp/schema'
import { Avatar, Button, Select, Tooltip, ruPlural } from '@/components/ui'
import { ChoiceChip } from './cell-content'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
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
  const [mounted, setMounted] = useState(false)
  const [narrow, setNarrow] = useState(false)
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

  return createPortal(
    <div className={styles.bar} role="toolbar" aria-label="Массовые действия">
      <span className={styles.count}>Выбрано {count} {ruPlural(count, 'строка', 'строки', 'строк')}</span>
      {statusField && onStatus ? (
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
      ) : null}
      {memberField && onAssign ? (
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
      ) : null}
      <Button type="button" variant="secondary" size="sm" onClick={onDelete} className={styles.danger} aria-label="Удалить" title="Удалить">
        <IconTrash size={16} aria-hidden />
        <span className={styles.dangerLabel}>Удалить</span>
      </Button>
      <Tooltip content="Снять выделение">
        <button type="button" className={styles.clear} aria-label="Снять выделение" title="Снять выделение" onClick={onClear}>
          <IconX size={16} aria-hidden />
        </button>
      </Tooltip>
    </div>,
    document.body,
  )
}
