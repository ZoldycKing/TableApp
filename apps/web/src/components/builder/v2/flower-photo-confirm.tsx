'use client'

import { useState } from 'react'
import {
  respondFlowerPhotoPublicAction,
} from '@/app/flower-extras-actions'
import type { FlowerPhotoPublicDto } from '@/lib/flower-extras'
import {
  flowerPhotoClientScheduleLine,
  type FlowerPhotoStatus,
} from '@/lib/flower-extras-shared'
import css from './flower-photo-confirm.module.css'

export function FlowerPhotoConfirmClient(props: {
  slug: string
  token: string
  initial: FlowerPhotoPublicDto
}) {
  const [status, setStatus] = useState<FlowerPhotoStatus>(props.initial.status)
  const [commentMode, setCommentMode] = useState(false)
  const [comment, setComment] = useState('')
  const [submitted, setSubmitted] = useState(
    props.initial.status === 'confirmed' || props.initial.status === 'change',
  )
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const photoSrc = props.initial.photoKey
    ? `/api/flower-photo/${encodeURIComponent(props.slug)}/${encodeURIComponent(props.token)}`
    : null

  const scheduleLine = flowerPhotoClientScheduleLine({
    date: props.initial.date,
    slot: props.initial.slot,
    pickup: props.initial.pickup,
  })

  const send = async (decision: 'confirmed' | 'change') => {
    setBusy(true)
    setError('')
    const result = await respondFlowerPhotoPublicAction(props.slug, {
      token: props.token,
      decision,
      comment: decision === 'change' ? comment : '',
    })
    setBusy(false)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setStatus(result.status as FlowerPhotoStatus)
    setSubmitted(true)
    setCommentMode(false)
  }

  const alreadyDone = submitted || status === 'confirmed' || status === 'change'

  return (
    <main className={css.page} data-flower-photo-confirm>
      <section className={css.card}>
        <p className={css.shop}>{props.initial.shopName}</p>
        <h1 className={css.title}>Ваш букет готов</h1>
        <p className={css.meta}>
          Заказ {props.initial.number || '—'}
          {props.initial.slot ? ` · ${props.initial.slot}` : ''}
        </p>
        {photoSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={css.photo} src={photoSrc} alt="Собранный букет" />
        ) : (
          <div className={css.photoEmpty}>Флорист ещё собирает букет</div>
        )}

        {alreadyDone ? (
          <div
            className={css.done}
            data-tone={status === 'change' ? 'amber' : undefined}
            data-flower-photo-done={status === 'confirmed' ? 'approved' : 'change'}
          >
            {status === 'change' ? (
              <>
                <strong>Флорист получил ваш комментарий и пришлёт новое фото</strong>
              </>
            ) : (
              <>
                <strong>Отлично! Отправляем букет</strong>
                <span>{scheduleLine}</span>
              </>
            )}
          </div>
        ) : !photoSrc ? (
          <p className={css.meta} role="status">Кнопки станут доступны, когда появится фото.</p>
        ) : commentMode ? (
          <div className={css.actions} data-flower-photo-change-form>
            <label className={css.field}>
              <span>Что поменять?</span>
              <textarea
                value={comment}
                onChange={event => setComment(event.target.value)}
                maxLength={2000}
                rows={4}
                placeholder="Например: больше эвкалипта, без лилий"
                aria-label="Что поменять?"
              />
            </label>
            {error ? <p className={css.error} role="alert">{error}</p> : null}
            <button
              type="button"
              className={css.primary}
              disabled={busy || !comment.trim()}
              onClick={() => void send('change')}
            >
              {busy ? 'Отправляем…' : 'Отправить'}
            </button>
            <button type="button" className={css.ghost} disabled={busy} onClick={() => setCommentMode(false)}>
              Назад
            </button>
          </div>
        ) : (
          <div className={css.actions}>
            {error ? <p className={css.error} role="alert">{error}</p> : null}
            <button type="button" className={css.primary} disabled={busy} onClick={() => void send('confirmed')}>
              {busy ? 'Сохраняем…' : 'Всё отлично'}
            </button>
            <button type="button" className={css.secondary} disabled={busy} onClick={() => setCommentMode(true)}>
              Хочу изменить
            </button>
          </div>
        )}
      </section>
    </main>
  )
}
