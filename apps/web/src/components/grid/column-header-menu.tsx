'use client'

import { useEffect, useId, useRef, useState, type RefObject, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  IconAdjustmentsHorizontal,
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconEyeOff,
  IconFilter,
  IconPencil,
  IconSortAscending,
  IconSortDescending,
  IconTrash,
} from '@tabler/icons-react'
import type { Field, Sort } from '@tableapp/schema'
import { Button, Modal, TextField } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { useFloatingPanel } from '@/components/ui/floating-panel'
import ui from '@/components/ui/ui.module.css'
import { FIELD_LABELS } from '@/lib/field-labels'
import { isComputed } from '@tableapp/schema'
import styles from './column-header-menu.module.css'

export type ColumnHeaderActions = {
  onSort: (direction: Sort['direction']) => void
  onFilter: () => void
  onRename: (name: string) => void
  onEditType: () => void
  onHide: () => void
  onDelete: () => void
}

type Props = {
  field: Field
  sort?: Sort | null
  readOnly?: boolean
  actions: ColumnHeaderActions
}

export function ColumnHeaderMenu({ field, sort = null, readOnly = false, actions }: Props) {
  const [open, setOpen] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(field.name)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const { panel, style } = useFloatingPanel(open, trigger)
  useDismiss(open, [trigger, panel], () => setOpen(false))
  const labelId = useId()

  useEffect(() => {
    if (!open) {
      setRenaming(false)
      setName(field.name)
    }
  }, [open, field.name])

  const sortIcon = sort?.direction === 'asc'
    ? <IconSortAscending size={14} aria-hidden />
    : sort?.direction === 'desc'
      ? <IconSortDescending size={14} aria-hidden />
      : <IconChevronDown size={14} className={styles.chevron} aria-hidden />

  return (
    <div className={styles.wrap}>
      <button
        ref={trigger}
        type="button"
        className={styles.heading}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? labelId : undefined}
        title={`${field.name} · ${FIELD_LABELS[field.type]}${isComputed(field.type) ? ' · Только просмотр' : ''}`}
        onClick={() => setOpen(value => !value)}
      >
        <span className={styles.name}>{field.name}</span>
        {sort ? sortIcon : <IconChevronDown size={14} className={styles.chevron} aria-hidden />}
      </button>
      {open && typeof document !== 'undefined' ? createPortal(
        <div
          ref={panel as RefObject<HTMLDivElement>}
          id={labelId}
          role="menu"
          className={`${ui.panel} ${styles.menu}`}
          style={{ ...style, visibility: open ? 'visible' : 'hidden' }}
        >
          {renaming ? (
            <form
              className={styles.rename}
              onSubmit={event => {
                event.preventDefault()
                const next = name.trim()
                if (next && next !== field.name) actions.onRename(next)
                setOpen(false)
              }}
            >
              <TextField
                label="Новое имя"
                labelHidden
                value={name}
                autoFocus
                onChange={event => setName(event.target.value)}
              />
              <div className={styles.renameActions}>
                <Button type="button" variant="secondary" size="sm" onClick={() => setRenaming(false)}>Отмена</Button>
                <Button type="submit" size="sm">Сохранить</Button>
              </div>
            </form>
          ) : (
            <>
              <MenuItem icon={<IconArrowUp size={16} />} label="Сортировать по возрастанию" onClick={() => { actions.onSort('asc'); setOpen(false) }} />
              <MenuItem icon={<IconArrowDown size={16} />} label="Сортировать по убыванию" onClick={() => { actions.onSort('desc'); setOpen(false) }} />
              <MenuItem icon={<IconFilter size={16} />} label="Фильтр по колонке" onClick={() => { actions.onFilter(); setOpen(false) }} />
              {!readOnly ? (
                <>
                  <div className={styles.sep} role="separator" />
                  <MenuItem icon={<IconPencil size={16} />} label="Переименовать" onClick={() => setRenaming(true)} />
                  <MenuItem icon={<IconAdjustmentsHorizontal size={16} />} label="Тип поля" onClick={() => { actions.onEditType(); setOpen(false) }} />
                  <MenuItem icon={<IconEyeOff size={16} />} label="Скрыть" onClick={() => { actions.onHide(); setOpen(false) }} />
                  {!isComputed(field.type) ? (
                    <MenuItem
                      icon={<IconTrash size={16} />}
                      label="Удалить колонку"
                      danger
                      onClick={() => { setConfirmDelete(true); setOpen(false) }}
                    />
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </div>,
        document.body,
      ) : null}
      <Modal
        title="Удалить колонку?"
        description="Это удалит данные во всех строках. Действие нельзя отменить из таблицы."
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setConfirmDelete(false)}>Отмена</Button>
            <Button
              type="button"
              size="sm"
              onClick={() => { actions.onDelete(); setConfirmDelete(false) }}
              style={{ background: 'var(--sc-danger)', borderColor: 'var(--sc-danger)' }}
            >
              Удалить колонку
            </Button>
          </>
        )}
      >
        <p className="m-0 text-sm text-[var(--color-ink-muted)]">Поле «{field.name}» будет удалено вместе со значениями.</p>
      </Modal>
    </div>
  )
}

function MenuItem({
  icon, label, onClick, danger = false,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
  danger?: boolean
}) {
  return (
    <button type="button" role="menuitem" className={styles.item} data-danger={danger || undefined} onClick={onClick}>
      <span className={styles.icon} aria-hidden>{icon}</span>
      <span className={styles.label}>{label}</span>
    </button>
  )
}
