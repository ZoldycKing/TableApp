'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { clearTemplateSamplesAction } from '@/app/template-actions'
import { Button } from '@/components/ui'
import css from './apps-workspace.module.css'

export function TemplatePreparation({
  appId,
  sampleCount,
  canEdit,
}: {
  appId: string
  sampleCount: number
  canEdit: boolean
}) {
  const [confirm, setConfirm] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const router = useRouter()

  const clear = () => {
    if (lock.current || !canEdit) return
    lock.current = true
    setPending(true)
    setError(null)
    void (async () => {
      try {
        const result = await clearTemplateSamplesAction(appId)
        if (!result.ok) {
          setError(result.error)
          return
        }
        setCleared(true)
        setConfirm(false)
        router.refresh()
      } catch {
        setError('Не удалось убрать примеры. Попробуйте ещё раз.')
      } finally {
        lock.current = false
        setPending(false)
      }
    })()
  }

  if (!sampleCount || cleared) {
    return cleared ? (
      <p role="status" className={css.hint}>Добавьте свои данные в таблицы ниже.</p>
    ) : null
  }

  return (
    <section aria-labelledby="template-examples" aria-busy={pending} className={css.setupCallout}>
      <h3 id="template-examples" className={css.teamTitle}>В таблицах есть учебные примеры</h3>
      <p className={css.hint}>Изучите их или уберите перед добавлением своих данных.</p>
      {canEdit ? (
        <div className={css.setupActs}>
          {confirm ? (
            <>
              <p className={css.hint}>
                Убрать учебные примеры? Ваши записи, изменённые и связанные с ними примеры останутся.
                Удалённое можно восстановить в истории таблиц.
              </p>
              <Button type="button" size="sm" loading={pending} onClick={clear}>
                Убрать примеры
              </Button>
              <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setConfirm(false)}>
                Оставить примеры
              </Button>
            </>
          ) : (
            <Button type="button" variant="secondary" size="sm" onClick={() => setConfirm(true)}>
              Начать со своих данных
            </Button>
          )}
        </div>
      ) : null}
      {error ? <p role="alert" className={css.alert}>{error}</p> : null}
    </section>
  )
}
