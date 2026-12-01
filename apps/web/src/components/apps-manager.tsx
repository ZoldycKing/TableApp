'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import type { AppMark } from '@tableapp/schema/app-marks'
import { deleteAppAction } from '@/app/app-actions'
import { AppIcon, Badge, Button, EmptyState, Modal, Skeleton, formatRuDate, ruCount } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { ShellIcon } from '@/components/shell/icons'
import css from './apps-workspace.module.css'

export type AppCardItem = {
  id: string
  name: string
  screens: number
  updatedAt: string
  published: boolean
  hasUnpublishedChanges?: boolean
  mark?: AppMark | null
  accent?: string
}

function statusBadge(published: boolean, hasChanges?: boolean) {
  if (!published) return <Badge tone="wait">Черновик</Badge>
  if (hasChanges) return <Badge tone="info">Есть изменения</Badge>
  return <Badge tone="ok">Опубликовано</Badge>
}

function updatedLabel(iso: string) {
  return formatRuDate(iso.slice(0, 10)) || null
}

export function AppsGridSkeleton() {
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

export function AppsManager({
  apps,
  canEdit = true,
  canCreate = false,
}: {
  apps: readonly AppCardItem[]
  canEdit?: boolean
  canCreate?: boolean
}) {
  const [removing, setRemoving] = useState<AppCardItem | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const menuRoot = useRef<HTMLDivElement>(null)
  const router = useRouter()
  useDismiss(Boolean(menuId), menuRoot, () => setMenuId(null))

  const confirmDelete = () => {
    if (!removing) return
    setError('')
    startTransition(async () => {
      try {
        const result = await deleteAppAction(removing.id)
        if (!result.ok) {
          setError(result.error ?? 'Не удалось удалить приложение')
          return
        }
        setRemoving(null)
        router.refresh()
      } catch {
        setError('Не удалось связаться с сервером. Проверьте соединение и повторите действие.')
      }
    })
  }

  if (!apps.length) {
    return (
      <div className={css.emptyBox}>
        <EmptyState
          icon={<ShellIcon name="apps" className="size-[18px]" />}
          title="Приложений пока нет"
          hint={canEdit
            ? 'Соберите приложение из таблиц или с нуля в конструкторе.'
            : 'Когда владелец подготовит приложение, оно появится здесь.'}
          action={canCreate ? <Button href="/apps/new" size="sm">Создать приложение</Button> : undefined}
        />
      </div>
    )
  }

  return (
    <div aria-busy={pending || undefined}>
      {!canEdit ? <p role="status" className={css.status}>У вас доступ только для просмотра.</p> : null}
      <ul className={css.grid} aria-label="Приложения">
        {apps.map(app => {
          const updated = updatedLabel(app.updatedAt)
          const open = menuId === app.id
          return (
            <li key={app.id}>
              <article className={css.card}>
                <Link href={`/apps/${app.id}`} className={css.cardHit} aria-label={`Открыть «${app.name}»`} />
                <AppIcon mark={app.mark} name={app.name} accent={app.accent} size="md" />
                <div className={css.cardBody}>
                  <div className={css.cardTop}>
                    <h2 className={css.cardName} title={app.name}>{app.name}</h2>
                    {canEdit ? (
                      <div className={css.cardMenu} ref={open ? menuRoot : undefined}>
                        <button
                          type="button"
                          className={css.menuTrigger}
                          aria-label={`Действия с «${app.name}»`}
                          aria-haspopup="menu"
                          aria-expanded={open}
                          onClick={() => setMenuId(current => current === app.id ? null : app.id)}
                        >
                          …
                        </button>
                        {open ? (
                          <div className={css.menu} role="menu">
                            <button
                              type="button"
                              role="menuitem"
                              className={css.menuItem}
                              onClick={() => {
                                setMenuId(null)
                                setRemoving(app)
                                setError('')
                              }}
                            >
                              Удалить
                            </button>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <div>{statusBadge(app.published, app.hasUnpublishedChanges)}</div>
                  <p className={css.cardMeta}>
                    {ruCount(app.screens, 'экран', 'экрана', 'экранов')}
                    {updated ? ` · ${updated}` : ''}
                  </p>
                </div>
              </article>
            </li>
          )
        })}
        {canCreate ? (
          <li>
            <Link href="/apps/new" className={css.addTile}>
              <span aria-hidden>+</span>
              Новое приложение
            </Link>
          </li>
        ) : null}
      </ul>

      <Modal
        title={removing ? `Удалить «${removing.name}»?` : 'Удалить приложение?'}
        open={Boolean(removing)}
        onClose={() => { if (!pending) setRemoving(null) }}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setRemoving(null)}>
              Оставить
            </Button>
            <Button type="button" variant="danger" size="sm" loading={pending} onClick={confirmDelete}>
              Удалить
            </Button>
          </>
        }
      >
        <p className={css.hint}>Экраны и настройки будут удалены. Таблицы и записи останутся.</p>
        {error ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
      </Modal>
    </div>
  )
}
