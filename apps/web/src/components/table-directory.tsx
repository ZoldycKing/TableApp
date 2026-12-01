'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { createTableAction, deleteTableAction, renameTableAction } from '@/app/actions'
import { usePlansUpgrade } from '@/components/plans-upgrade'
import { AppIcon, Badge, Button, EmptyState, Modal, PageHeader, TextField, Skeleton, formatRuDate, ruCount } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { ShellIcon } from '@/components/shell/icons'
import { isLimitReachedFailure } from '@/lib/limit-result'
import type { DirectoryTable } from '@/lib/table-directory-data'
import { tableWorkLink } from '@/lib/table-work-link'
import css from './apps-workspace.module.css'

export type { DirectoryTable } from '@/lib/table-directory-data'

export function TablesGridSkeleton() {
  return (
    <div className={css.skeletonList} aria-hidden>
      {[0, 1, 2].map(index => (
        <div key={index} className={css.skeletonRow}>
          <Skeleton height={32} width={32} shape="pill" />
          <div className={css.skeletonCopy}>
            <Skeleton height={16} width="42%" />
            <Skeleton height={12} width="28%" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function TableDirectory({ tables, canCreate }: {
  tables: DirectoryTable[]
  canCreate: boolean
}) {
  const router = useRouter()
  const { openPlans } = usePlansUpgrade()
  const [creating, setCreating] = useState(false)
  const [renaming, setRenaming] = useState<DirectoryTable | null>(null)
  const [removing, setRemoving] = useState<DirectoryTable | null>(null)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [menuId, setMenuId] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const menuRoot = useRef<HTMLDivElement>(null)
  useDismiss(Boolean(menuId), menuRoot, () => setMenuId(null))

  const visible = tables.filter(table =>
    table.name.toLocaleLowerCase('ru-RU').includes(search.trim().toLocaleLowerCase('ru-RU')),
  )
  const canEditAny = canCreate || tables.some(table => table.access === 'edit')

  const openCreate = () => {
    setCreating(true)
    setName('')
    setError(null)
  }

  const openRename = (table: DirectoryTable) => {
    setMenuId(null)
    setRenaming(table)
    setName(table.name)
    setError(null)
  }

  const create = () => {
    if (pending || !canCreate || !name.trim()) return
    setError(null)
    startTransition(async () => {
      try {
        const result = await createTableAction(name.trim())
        if (!result.ok) {
          if (isLimitReachedFailure(result)) {
            setCreating(false)
            setName('')
            openPlans({ notice: result.error, resource: result.resource })
            return
          }
          return setError(result.error)
        }
        setCreating(false)
        setName('')
        router.push(tableWorkLink(result.tableId, true))
      } catch {
        setError('Не удалось создать таблицу. Попробуйте ещё раз.')
      }
    })
  }

  const rename = () => {
    if (pending || !renaming || !name.trim()) return
    setError(null)
    startTransition(async () => {
      try {
        const result = await renameTableAction(renaming.id, name.trim())
        if (!result.ok) return setError(result.error)
        setRenaming(null)
        setName('')
        router.refresh()
      } catch {
        setError('Не удалось переименовать таблицу. Попробуйте ещё раз.')
      }
    })
  }

  const confirmDelete = () => {
    if (pending || !removing) return
    setError(null)
    startTransition(async () => {
      try {
        const result = await deleteTableAction(removing.id)
        if (!result.ok) return setError(result.error)
        setRemoving(null)
        router.refresh()
      } catch {
        setError('Не удалось удалить таблицу. Попробуйте ещё раз.')
      }
    })
  }

  const createModal = (
    <Modal
      title="Новая таблица"
      open={creating}
      onClose={() => { if (!pending) { setCreating(false); setName(''); setError(null) } }}
      footer={(
        <>
          <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => { setCreating(false); setName(''); setError(null) }}>
            Отмена
          </Button>
          <Button type="button" size="sm" loading={pending} disabled={!name.trim()} onClick={create}>
            Создать
          </Button>
        </>
      )}
    >
      <TextField
        label="Название таблицы"
        autoFocus
        value={name}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            create()
          }
        }}
        disabled={pending}
        required
        placeholder="Например, товары"
        maxLength={160}
      />
      {error && creating ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
    </Modal>
  )

  const renameModal = (
    <Modal
      title={renaming ? `Переименовать «${renaming.name}»` : 'Переименовать таблицу'}
      open={Boolean(renaming)}
      onClose={() => { if (!pending) { setRenaming(null); setName(''); setError(null) } }}
      footer={(
        <>
          <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => { setRenaming(null); setName(''); setError(null) }}>
            Отмена
          </Button>
          <Button type="button" size="sm" loading={pending} disabled={!name.trim()} onClick={rename}>
            Сохранить
          </Button>
        </>
      )}
    >
      <TextField
        label="Название таблицы"
        autoFocus
        value={name}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.preventDefault()
            rename()
          }
        }}
        disabled={pending}
        required
        maxLength={160}
      />
      {error && renaming ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
    </Modal>
  )

  const deleteModal = (
    <Modal
      title={removing ? `Удалить «${removing.name}»?` : 'Удалить таблицу?'}
      open={Boolean(removing)}
      onClose={() => { if (!pending) { setRemoving(null); setError(null) } }}
      footer={(
        <>
          <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => { setRemoving(null); setError(null) }}>
            Оставить
          </Button>
          <Button type="button" variant="danger" size="sm" loading={pending} onClick={confirmDelete}>
            Удалить
          </Button>
        </>
      )}
    >
      <p className={css.hint}>Таблица, поля и все записи будут удалены без возможности восстановления.</p>
      {error && removing ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
    </Modal>
  )

  const headerActions = canCreate && tables.length > 0 ? (
    <Button type="button" size="sm" onClick={openCreate}>Новая таблица</Button>
  ) : null

  return (
    <main className={css.root}>
      <PageHeader
        title="Таблицы"
        subtitle={canEditAny ? 'Откройте таблицу и работайте с данными.' : 'Откройте таблицу, чтобы посмотреть записи.'}
        actions={headerActions}
      />

      {!tables.length ? (
        <EmptyState
          icon={<ShellIcon name="table" className="size-[18px]" />}
          title={canCreate ? 'Таблиц пока нет' : 'Нет доступных таблиц'}
          hint={canCreate
            ? 'Создайте свою таблицу, загрузите файл или начните с готового шаблона.'
            : 'Таблицы появятся здесь, когда владелец откроет к ним доступ.'}
          action={canCreate ? (
            <div className={css.emptyActions}>
              <Button type="button" size="sm" onClick={openCreate}>Новая таблица</Button>
              <Button href="/import" variant="secondary" size="sm">Импорт</Button>
              <Button href="/templates" variant="secondary" size="sm">Выбрать шаблон</Button>
            </div>
          ) : undefined}
        />
      ) : (
        <div>
          <div className={css.toolbar}>
            <p className={css.status} style={{ margin: 0 }}>
              Всего таблиц: {tables.length}
            </p>
            {tables.length > 3 ? (
              <div className={css.searchWrap}>
                <TextField
                  label="Поиск таблицы"
                  labelHidden
                  type="search"
                  value={search}
                  onChange={event => setSearch(event.target.value)}
                  placeholder="Найти таблицу"
                />
              </div>
            ) : null}
          </div>

          <ul className={css.panelList} aria-label="Таблицы">
            {visible.map(table => {
              const updated = formatRuDate(table.updatedAt.slice(0, 10))
              const open = menuId === table.id
              const editable = table.access ? table.access === 'edit' : canCreate
              const workHref = tableWorkLink(table.id, editable)
              return (
                <li key={table.id} className={css.panelRow}>
                  <Link
                    href={workHref}
                    className={css.panelHit}
                    aria-label={table.name}
                  />
                  <AppIcon name={table.name} templateId={table.templateId} size="sm" />
                  <div className={css.panelBody}>
                    <div className={css.panelTop}>
                      <h2 className={css.panelName} title={table.name}>{table.name}</h2>
                      {table.access === 'view' ? <Badge tone="wait">Просмотр</Badge> : null}
                    </div>
                    <p className={css.panelMeta}>
                      {ruCount(table.rowCount, 'запись', 'записи', 'записей')}
                      {' · '}
                      {ruCount(table.fieldCount, 'поле', 'поля', 'полей')}
                      {updated ? <span className={css.panelDateMobile}> · {updated}</span> : null}
                    </p>
                  </div>
                  {updated ? <span className={css.panelDate}>Изменена {updated}</span> : null}
                  <div className={css.cardMenu} ref={open ? menuRoot : undefined}>
                    <button
                      type="button"
                      className={css.menuTrigger}
                      aria-label={`Действия с «${table.name}»`}
                      aria-haspopup="menu"
                      aria-expanded={open}
                      onClick={() => setMenuId(current => current === table.id ? null : table.id)}
                    >
                      …
                    </button>
                    {open ? (
                      <div className={css.menu} role="menu">
                        <Link
                          href={workHref}
                          role="menuitem"
                          className={css.menuItemNeutral}
                          onClick={() => setMenuId(null)}
                        >
                          Открыть
                        </Link>
                        {editable ? (
                          <button
                            type="button"
                            role="menuitem"
                            className={css.menuItemNeutral}
                            onClick={() => openRename(table)}
                          >
                            Переименовать
                          </button>
                        ) : null}
                        <Link
                          href={`/tables/${encodeURIComponent(table.id)}`}
                          role="menuitem"
                          className={css.menuItemNeutral}
                          onClick={() => setMenuId(null)}
                        >
                          Настройки
                        </Link>
                        {editable && canCreate ? (
                          <button
                            type="button"
                            role="menuitem"
                            className={css.menuItem}
                            onClick={() => {
                              setMenuId(null)
                              setRemoving(table)
                              setError(null)
                            }}
                          >
                            Удалить
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>

          {!visible.length ? (
            <p role="status" className={css.status} style={{ marginTop: 16 }}>
              По запросу «{search}» таблиц нет. Попробуйте другое название.
            </p>
          ) : null}

          {canCreate ? (
            <div className={css.secondaryLinks}>
              <Link href="/import" className={css.textLink}>Загрузить Excel или CSV</Link>
              <Link href="/templates" className={css.textLink}>Выбрать шаблон</Link>
            </div>
          ) : null}
        </div>
      )}

      {createModal}
      {renameModal}
      {deleteModal}
    </main>
  )
}
