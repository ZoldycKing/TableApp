'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { confirmTestPaymentAction } from '@/app/pay/actions'
import { Button } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export type ConfirmTestPaymentDemo = 'loading' | 'error'

/** Кнопки проверочного контура: за провайдера нажимает человек. */
export function ConfirmTestPayment({
  id,
  done,
  demo = null,
}: {
  id: string
  done: boolean
  /**
   * Только для визуальных скринов вне production (`?demo=` на `/pay/[id]`):
   * `loading` — кнопки в состоянии ожидания, `error` — ошибка применения.
   */
  demo?: ConfirmTestPaymentDemo | null
}) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(
    demo === 'error'
      ? 'Не применено: платёж не найден у провайдера. Обновите страницу или начните оплату заново.'
      : null,
  )
  const [pending, startTransition] = useTransition()
  const busy = pending || demo === 'loading'

  const send = (outcome: 'succeeded' | 'canceled' | 'refunded') => {
    if (demo) return
    setError(null)
    startTransition(async () => {
      const result = await confirmTestPaymentAction(id, outcome)
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.push('/usage')
    })
  }

  return (
    <div className="mt-6 space-y-2">
      {done ? (
        <>
          <Button type="button" href="/usage" size="sm" className="w-full" disabled={busy}>
            К использованию
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={busy}
            loading={busy && !error}
            onClick={() => send('refunded')}
          >
            Вернуть деньги
          </Button>
        </>
      ) : (
        <>
          <Button
            type="button"
            size="sm"
            className="w-full"
            disabled={busy}
            loading={busy}
            onClick={() => send('succeeded')}
          >
            {busy ? 'Применяем…' : 'Подтвердить оплату'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="w-full"
            disabled={busy}
            onClick={() => send('canceled')}
          >
            Отменить платёж
          </Button>
        </>
      )}

      {error ? (
        <p role="alert" className={css.alert}>
          {error}
        </p>
      ) : null}
    </div>
  )
}
