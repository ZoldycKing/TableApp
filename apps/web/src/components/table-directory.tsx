'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { createTableAction } from '@/app/actions'
import { Avatar, Badge, Button, EmptyState, Modal, TextField, Skeleton, formatRuDate, ruCount } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { ShellIcon } from '@/components/shell/icons'
import type { DirectoryTable } from '@/lib/table-directory-data'
import { tableWorkLink } from '@/lib/table-work-link'
import css from './apps-workspace.module.css'

export type { DirectoryTable } from '@/lib/table-directory-data'

export function TablesGridSkeleton() {
  return (
    <div className={css.skeletonGrid} aria-hidden>
      {[0, 1, 2].map(index => (
        <div key={index} className={css.skeletonCard}>
          <Skeleton height={32} width={32} shape="pill" />
          <Skeleton height={16} width="62%" />
          <Skeleton height={12} width="44%" />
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
  const [creating, setCreating] = useState(false)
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
    setError(null)
  }

  const create = () => {
    if (pending || !canCreate || !name.trim()) return
    setError(null)
    startTransition(async () => {
      try {
        const result = await createTableAction(name.trim())
        if (!result.ok) return setError(result.error)
        setCreating(false)
        setName('')
        router.push(tableWorkLink(result.tableId, true))
      } catch {
        setError('Не удалось создать таблицу. Попробуйте ещё раз.')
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
      {error ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
    </Modal>
  )

  return (
    <main className={css.root}>
      <header className={css.top}>
        <div className={css.copy}>
          <h1 className={css.title}>Таблицы</h1>
          <p className={css.sub}>
            {canEditAny ? 'Откройте таблицу и работайте с данными.' : 'Откройте таблицу, чтобы посмотреть записи.'}
          </p>
        </div>
        {canCreate && tables.length > 0 ? (
          <div className={css.acts}>
            <Button type="button" size="sm" onClick={openCreate}>Новая таблица</Button>
          </div>
        ) : null}
      </header>

      {!tables.length ? (
        <div className={css.emptyBox}>
          <EmptyState
            icon={<ShellIcon name="table" className="size-[18px]" />}
            title={canCreate ? 'Таблиц пока нет' : 'Нет доступных таблиц'}
            hint={canCreate
              ? 'Создайте свою таблицу, загрузите файл или начните с готового шаблона.'
              : 'Таблицы появятся здесь, когда владелец откроет к ним доступ.'}
            action={canCreate ? (
              <div className={css.emptyActions}>
                <Button type="button" size="sm" onClick={openCreate}>Новая таблица</Button>
                <Button href="/import" variant="secondary" size="sm">Загрузить Excel или CSV</Button>
                <Button href="/templates" variant="secondary" size="sm">Выбрать шаблон</Button>
              </div>
            ) : undefined}
          />
        </div>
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

          <ul className={css.grid} aria-label="Таблицы">
            {visible.map(table => {
              const updated = formatRuDate(table.updatedAt.slice(0, 10))
              const open = menuId === table.id
              const editable = table.access ? table.access === 'edit' : canCreate
              return (
                <li key={table.id}>
                  <article className={css.card}>
                    <Link
                      href={tableWorkLink(table.id, editable)}
                      className={css.cardHit}
                      aria-label={table.name}
                    />
                    <Avatar id={table.id} size={36} label={`Значок ${table.name}`} />
                    <div className={css.cardBody}>
                      <div className={css.cardTop}>
                        <h2 className={css.cardName} title={table.name}>{table.name}</h2>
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
                                href={`/tables/${encodeURIComponent(table.id)}`}
                                role="menuitem"
                                className={css.menuItemNeutral}
                                aria-label={`Сведения о таблице «${table.name}»`}
                                onClick={() => setMenuId(null)}
                              >
                                Сведения
                              </Link>
                            </div>
                          ) : null}
                        </div>
                      </div>
                      {table.access === 'view' ? <div><Badge tone="wait">Просмотр</Badge></div> : null}
                      <p className={css.cardMeta}>
                        {ruCount(table.rowCount, 'запись', 'записи', 'записей')}
                        {' · '}
                        {ruCount(table.fieldCount, 'поле', 'поля', 'полей')}
                        {updated ? ` · ${updated}` : ''}
                      </p>
                    </div>
                  </article>
                </li>
              )
            })}
            {canCreate ? (
              <li>
                <Link href="/import" className={css.addTile}>
                  <span aria-hidden>+</span>
                  Загрузить Excel или CSV
                </Link>
              </li>
            ) : null}
          </ul>

          {!visible.length ? (
            <p role="status" className={css.status} style={{ marginTop: 16 }}>
              По запросу «{search}» таблиц нет. Попробуйте другое название.
            </p>
          ) : null}

          {canCreate ? (
            <div className={css.secondaryLinks}>
              <Link href="/templates" className={css.bannerLink}>Выбрать шаблон</Link>
            </div>
          ) : null}
        </div>
      )}

      {createModal}
    </main>
  )
}
