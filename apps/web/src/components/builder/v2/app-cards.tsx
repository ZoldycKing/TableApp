'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { deleteAppAction } from '@/app/app-actions'
import { Badge, Button, Modal } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export type BuilderV2Summary = { id: string; name: string; screens: number }

export function BuilderV2AppCards({ apps, canEdit }: { apps: readonly BuilderV2Summary[]; canEdit: boolean }) {
  const [removing, setRemoving] = useState<BuilderV2Summary | null>(null)
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const router = useRouter()

  const remove = () => {
    if (!removing) return
    setError('')
    startTransition(async () => {
      try {
        const result = await deleteAppAction(removing.id)
        if (!result.ok) {
          setError(result.error)
          return
        }
        setRemoving(null)
        router.refresh()
      } catch {
        setError('Не удалось связаться с сервером. Попробуйте ещё раз.')
      }
    })
  }

  if (!apps.length) return null

  return (
    <>
      <ul className={css.list} aria-label="Черновики конструктора">
        {apps.map(app => (
          <li key={app.id} className={css.row}>
            <div className={css.rowBody}>
              <h2 className={css.rowTitle}>
                {app.name}
                <Badge tone="wait">Черновик</Badge>
              </h2>
              <p className={css.rowMeta}>Экранов: {app.screens.toLocaleString('ru-RU')}</p>
              <div className={css.rowActs}>
                <Button href={`/apps/${app.id}`} variant="primary" size="sm">
                  {canEdit ? 'Конструктор' : 'Экраны'}
                </Button>
                {canEdit ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => { setRemoving(app); setError('') }}
                  >
                    Удалить
                  </Button>
                ) : null}
              </div>
            </div>
          </li>
        ))}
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
            <Button type="button" variant="danger" size="sm" loading={pending} onClick={remove}>
              Удалить
            </Button>
          </>
        }
      >
        <p className={css.hint}>Экраны и настройки будут удалены. Таблицы и записи останутся.</p>
        {error ? <p role="alert" className={css.alert} style={{ marginTop: 12 }}>{error}</p> : null}
      </Modal>
    </>
  )
}
