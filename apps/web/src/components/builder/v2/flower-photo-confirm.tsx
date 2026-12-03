'use client'

import { useState } from 'react'
import {
  respondFlowerPhotoPublicAction,
} from '@/app/flower-extras-actions'
import type { FlowerPhotoPublicDto } from '@/lib/flower-extras'
import { flowerPhotoStatusLabel, type FlowerPhotoStatus } from '@/lib/flower-extras-shared'
import css from './flower-photo-confirm.module.css'

export function FlowerPhotoConfirmClient(props: {
  slug: string
  token: string
  initial: FlowerPhotoPublicDto
}) {
  const [status, setStatus] = useState<FlowerPhotoStatus>(props.initial.status)
  const [commentMode, setCommentMode] = useState(false)
  const [comment, setComment] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const photoSrc = props.initial.photoKey
    ? `/api/flower-photo/${encodeURIComponent(props.slug)}/${encodeURIComponent(props.token)}`
    : null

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

  const alreadyDone = status === 'confirmed' || status === 'change'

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

        {alreadyDone || submitted ? (
          <p className={css.done} data-tone={status === 'change' ? 'amber' : undefined} data-flower-photo-done>
            {status === 'change'
              ? 'Мы получили пожелание и свяжемся с вами.'
              : 'Спасибо! Передали флористу'}
            {status === 'change' && (comment || props.initial.comment)
              ? ` «${comment || props.initial.comment}»`
              : null}
          </p>
        ) : !photoSrc ? (
          <p className={css.meta} role="status">Кнопки станут доступны, когда появится фото.</p>
        ) : commentMode ? (
          <div className={css.actions}>
            <label className={css.field}>
              <span>Что изменить?</span>
              <textarea
                value={comment}
                onChange={event => setComment(event.target.value)}
                maxLength={2000}
                rows={4}
                aria-label="Комментарий к изменениям"
              />
            </label>
            {error ? <p className={css.error} role="alert">{error}</p> : null}
            <button type="button" className={css.primary} disabled={busy} onClick={() => void send('change')}>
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

        {status !== 'none' && alreadyDone ? (
          <p className={css.meta}>{flowerPhotoStatusLabel(status)}</p>
        ) : null}
      </section>
    </main>
  )
}
