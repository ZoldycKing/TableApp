'use client'

import { useState, useTransition } from 'react'
import type { ActionResult } from '@/app/actions'
import { TABLE_PERMISSION_LABELS, type TableAccess, type TablePermission } from '@/lib/table-permissions'
import { Button, Modal, RadioGroup, Select } from '@/components/ui'
import css from './apps-workspace.module.css'

export type AccessTable = { id: string; name: string }

export function TableAccessDialog({
  name,
  role,
  tables,
  initialAccess,
  onSave,
  onClose,
  saveLabel = 'Сохранить доступ',
}: {
  name: string
  role: string
  tables: AccessTable[]
  initialAccess?: TableAccess | null
  onSave: (access: TableAccess | null) => Promise<ActionResult>
  onClose: () => void
  saveLabel?: string
}) {
  const [all, setAll] = useState(initialAccess == null)
  const [access, setAccess] = useState<TableAccess>(() =>
    Object.fromEntries(
      tables.map(table => [
        table.id,
        initialAccess?.[table.id] === 'edit' && role === 'viewer'
          ? 'view'
          : initialAccess?.[table.id] ?? 'none',
      ]),
    ),
  )
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()

  const save = () => startTransition(async () => {
    setError(null)
    try {
      const result = await onSave(all ? null : access)
      if (!result.ok) setError(result.error)
      else onClose()
    } catch {
      setError('Не удалось сохранить доступ. Проверьте соединение и повторите попытку.')
    }
  })

  const permissionOptions = (['none', 'view', 'edit'] as const)
    .filter(level => role !== 'viewer' || level !== 'edit')
    .map(level => ({ value: level, label: TABLE_PERMISSION_LABELS[level] }))

  return (
    <Modal
      title="Доступ к таблицам"
      open
      size="lg"
      onClose={() => { if (!pending) onClose() }}
      footer={(
        <>
          <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={onClose}>
            Отмена
          </Button>
          <Button type="button" size="sm" loading={pending} onClick={save}>
            {saveLabel}
          </Button>
        </>
      )}
    >
      <p className={css.hint} style={{ marginBottom: 16 }}>{name}</p>
      <fieldset disabled={pending} className={css.accessFieldset}>
        <legend className={css.srOnly}>Какие таблицы доступны участнику</legend>
        <RadioGroup
          label="Объём доступа к таблицам"
          value={all ? 'all' : 'selected'}
          onValue={value => setAll(value === 'all')}
          options={[
            { value: 'all', label: 'Все таблицы' },
            { value: 'selected', label: 'Выбранные таблицы' },
          ]}
        />
        {all ? (
          <p className={css.hint} style={{ marginTop: 16 }}>
            {role === 'viewer'
              ? 'Участник видит все таблицы, но не меняет данные.'
              : 'Участник может редактировать все таблицы и настраивать приложения.'}
          </p>
        ) : (
          <>
            <ul className={css.accessList}>
              {tables.map(table => (
                <li key={table.id} className={css.accessRow}>
                  <span className={css.accessName}>{table.name}</span>
                  <Select
                    label={`Доступ: ${table.name}`}
                    labelHidden
                    value={access[table.id] ?? 'none'}
                    options={permissionOptions}
                    onValue={value => setAccess(current => ({
                      ...current,
                      [table.id]: value as TablePermission,
                    }))}
                  />
                </li>
              ))}
            </ul>
            {!tables.length ? <p className={css.teamFoot}>В пространстве пока нет таблиц.</p> : null}
            <p className={css.teamFoot}>
              Новые таблицы закрыты, пока вы не дадите к ним доступ. Настройка полей и приложений остаётся у участников с полным доступом.
            </p>
          </>
        )}
      </fieldset>
      {error ? <p role="alert" className={css.alert} style={{ marginTop: 16 }}>{error}</p> : null}
    </Modal>
  )
}
