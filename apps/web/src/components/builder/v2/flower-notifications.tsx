'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { AppV2 } from '@tableapp/schema/app-v2'
import {
  dismissFlowerReminderAction,
  loadFlowerClientHolidaysAction,
  type FlowerClientHolidayDto,
} from '@/app/flower-client-actions'
import { ProtoIcon } from '../prototype/icons'
import { usePublishedV2 } from './published-context'
import css from './flower-notifications.module.css'

export function FlowerNotificationsBell({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<FlowerClientHolidayDto[]>([])
  const root = useRef<HTMLDivElement>(null)

  const reload = useCallback(async () => {
    if (!published?.slug || !app.flower?.clientsTableId) {
      setItems([])
      return
    }
    const result = await loadFlowerClientHolidaysAction(published.slug)
    if (result.ok) setItems(result.data)
  }, [published?.slug, app.flower?.clientsTableId])

  useEffect(() => { void reload() }, [reload, published?.revision, published?.dataVersion])

  useEffect(() => {
    if (!open) return
    const onDoc = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [open])

  if (!app.flower?.clientsTableId) {
    return <button type="button" className={css.iconBtn} aria-label="Уведомления"><ProtoIcon name="bell" size={16} /></button>
  }

  return (
    <div className={css.wrap} ref={root} data-flower-notifications>
      <button
        type="button"
        className={css.iconBtn}
        aria-label="Уведомления"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <ProtoIcon name="bell" size={16} />
        {items.length ? <i className={css.dot} aria-hidden /> : null}
      </button>
      {open && typeof document !== 'undefined' ? createPortal(
        <div className={css.panel} role="dialog" aria-label="Напоминания">
          <strong>Напоминания</strong>
          {!items.length ? <p className={css.empty}>Пока тихо</p> : (
            <ul className={css.list}>
              {items.map(item => (
                <li key={`${item.clientId}-${item.dateId}`}>
                  <span><b>{item.clientName}</b> · {item.occasion} · {item.relativeLabel}</span>
                  <button
                    type="button"
                    className={css.dismiss}
                    onClick={() => {
                      if (!published?.slug) return
                      void dismissFlowerReminderAction(published.slug, {
                        clientId: item.clientId,
                        dateId: item.dateId,
                        year: item.year,
                      }).then(result => { if (result.ok) void reload() })
                    }}
                  >
                    Скрыть
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>,
        document.body,
      ) : null}
    </div>
  )
}
