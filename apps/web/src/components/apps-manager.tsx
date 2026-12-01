'use client'

import type { App } from '@tableapp/schema'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { AppAccessSettings } from './app-access-settings'
import type { TableSummary } from '@/lib/queries'
import { Badge, Button, EmptyState, Modal, TextField, formatRuDate } from '@/components/ui'
import {
  deleteAppAction,
  changeAppSlugAction,
  publishAppAction,
  unpublishAppAction,
  updateAppDraftAction,
} from '@/app/app-actions'
import css from './apps-workspace.module.css'

export type AppRow = { app: App; publishedAt: string | null; published?: boolean; origin: string; addressLocked?: boolean; hasUnpublishedChanges?: boolean; stockAutomation?: boolean }

function appStatus(published: boolean, hasChanges?: boolean) {
  if (!published) return <Badge tone="wait">Черновик</Badge>
  if (hasChanges) return <Badge tone="info">Есть изменения</Badge>
  return <Badge tone="ok">Опубликовано</Badge>
}

function publishedLabel(publishedAt: string | null) {
  if (!publishedAt) return null
  const day = formatRuDate(publishedAt.slice(0, 10))
  return day ? `Опубликовано ${day}` : null
}

export function AppsManager({ apps, tables, canEdit = true }: { apps: AppRow[]; tables: TableSummary[]; canEdit?: boolean }) {
  const [error, setError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [removing, setRemoving] = useState<AppRow | null>(null)
  const [deleteError, setDeleteError] = useState('')
  const router = useRouter()

  const run = (work: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null)
    startTransition(async () => {
      try {
        const result = await work()
        if (!result.ok) return setError(result.error ?? 'Не удалось выполнить действие')
        router.refresh()
      } catch { setError('Не удалось связаться с сервером. Проверьте соединение и повторите действие.') }
    })
  }

  const confirmDelete = () => {
    if (!removing) return
    setDeleteError('')
    startTransition(async () => {
      try {
        const result = await deleteAppAction(removing.app.id)
        if (!result.ok) {
          setDeleteError(result.error ?? 'Не удалось удалить приложение')
          return
        }
        setRemoving(null)
        router.refresh()
      } catch {
        setDeleteError('Не удалось связаться с сервером. Проверьте соединение и повторите действие.')
      }
    })
  }

  if (apps.length === 0) {
    return (
      <EmptyState
        title="Приложений пока нет"
        hint={canEdit
          ? 'Начните с таблицы: выберите данные, подготовьте экраны и доступ, затем опубликуйте приложение.'
          : 'Когда владелец подготовит приложение, оно появится здесь.'}
        action={canEdit ? (
          <div className={css.rowActs}>
            <Button href="/tables" variant="secondary" size="sm">Выбрать таблицу</Button>
            <Button href="/templates" variant="ghost" size="sm">Шаблоны</Button>
          </div>
        ) : undefined}
      />
    )
  }

  return (
    <div aria-busy={pending || undefined}>
      {error ? <p role="alert" className={css.alert}>{error}</p> : null}
      {!canEdit ? <p role="status" className={css.status}>У вас доступ только для просмотра. Изменение настроек и публикация недоступны.</p> : null}
      <ul className={css.list}>
        {apps.map((row) => {
          const { app, publishedAt, published, origin, addressLocked, hasUnpublishedChanges, stockAutomation } = row
          const url = `${origin}/a/${app.slug}`
          const isPublished = published ?? Boolean(publishedAt)
          const publishedDay = publishedLabel(publishedAt)
          return (
            <li key={app.id} className={css.row}>
              <div className={css.rowBody}>
                <h2 className={css.rowTitle}>
                  {app.name}
                  {appStatus(isPublished, hasUnpublishedChanges)}
                </h2>
                <p className={css.rowMeta}>
                  {!isPublished
                    ? 'Рабочая ссылка появится после публикации.'
                    : hasUnpublishedChanges
                      ? 'Пользователи видят предыдущую опубликованную версию.'
                      : 'Приложение доступно по рабочей ссылке.'}
                  {publishedDay ? ` · ${publishedDay}` : ''}
                </p>
                {isPublished ? (
                  <a href={`/a/${app.slug}`} target="_blank" rel="noreferrer" className={css.rowLink}>{url}</a>
                ) : null}
                <div className={css.rowActs}>
                  <Button
                    href={`/apps/${app.id}`}
                    variant={hasUnpublishedChanges || !isPublished ? 'primary' : 'secondary'}
                    size="sm"
                  >
                    {canEdit ? hasUnpublishedChanges ? 'Проверить' : 'Настроить' : 'Смотреть'}
                  </Button>
                  {isPublished ? (
                    <Button href={`/a/${app.slug}`} variant={hasUnpublishedChanges ? 'secondary' : 'primary'} size="sm">
                      Открыть
                    </Button>
                  ) : null}
                  {stockAutomation ? (
                    <Button href={`/apps/${encodeURIComponent(app.id)}/automations`} variant="ghost" size="sm">
                      Автоматизация
                    </Button>
                  ) : null}
                </div>

                <details className={css.details}>
                  <summary>Публикация, ссылка и доступ</summary>
                  <div className={css.detailsBody}>
                    <p className={css.hint}>Настройки сохраняются в черновике. Пользователи увидят их после публикации.</p>
                    {canEdit ? (
                      <div className={css.rowActs}>
                        <Button
                          type="button"
                          size="sm"
                          loading={pending}
                          onClick={() => run(() => publishAppAction(app.id, app))}
                        >
                          {isPublished ? 'Опубликовать снова' : 'Опубликовать'}
                        </Button>
                        {isPublished ? (
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            loading={pending}
                            onClick={() => run(() => unpublishAppAction(app.id))}
                          >
                            Снять с публикации
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={pending}
                          onClick={() => { setRemoving(row); setDeleteError('') }}
                        >
                          Удалить
                        </Button>
                      </div>
                    ) : null}

                    <div className={css.fields}>
                      <TextField
                        label="Название"
                        disabled={!canEdit || pending}
                        defaultValue={app.name}
                        onBlur={(event) => {
                          if (event.target.value.trim() === app.name) return
                          run(() => updateAppDraftAction(app.id, { ...app, name: event.target.value.trim() }))
                        }}
                      />
                      <AppAddress
                        app={app}
                        origin={origin}
                        locked={addressLocked ?? isPublished}
                        disabled={!canEdit || pending}
                        onSave={slug => run(() => changeAppSlugAction(app.id, slug, app.slug))}
                      />
                    </div>

                    <fieldset disabled={!canEdit || pending} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
                      <AppAccessSettings
                        app={app}
                        tables={tables}
                        onChange={(next) => run(() => updateAppDraftAction(app.id, next))}
                      />
                    </fieldset>

                    <p className={css.hint}>
                      Публикация делает снимок: правки видны пользователям только после следующей публикации.
                    </p>
                  </div>
                </details>
              </div>
            </li>
          )
        })}
      </ul>

      <Modal
        title={removing ? `Удалить «${removing.app.name}»?` : 'Удалить приложение?'}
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
        {deleteError ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{deleteError}</p> : null}
      </Modal>
    </div>
  )
}

function AppAddress({ app, origin, locked, disabled, onSave }: { app: App; origin: string; locked: boolean; disabled: boolean; onSave: (slug: string) => void }) {
  const [slug, setSlug] = useState(app.slug)
  useEffect(() => setSlug(app.slug), [app.slug])
  return (
    <div className={css.stack}>
      <TextField
        label="Адрес"
        mono
        value={slug}
        disabled={disabled || locked}
        onChange={event => setSlug(event.target.value)}
      />
      {locked ? (
        <p className={css.hint}>Адрес закреплён после первой публикации, чтобы ссылки клиентов продолжали работать.</p>
      ) : (
        <>
          <p className={css.hint}>После публикации: {origin}/a/{slug}</p>
          <Button type="button" variant="secondary" size="sm" disabled={disabled || slug === app.slug} onClick={() => onSave(slug.trim())}>
            Сохранить адрес
          </Button>
          <p className={css.hint}>Адрес можно выбрать до первой публикации. После неё он останется постоянным.</p>
        </>
      )}
    </div>
  )
}
