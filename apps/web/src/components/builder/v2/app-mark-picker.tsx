'use client'

import { useCallback, useState } from 'react'
import { APP_MARK_KEYS, APP_MARK_LETTER, type AppMark } from '@tableapp/schema/app-marks'
import { AppIcon } from '@/components/ui/app-icon'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { APP_MARK_LABELS, pickAppIcon } from '@/lib/app-icon'
import css from './app-mark-picker.module.css'

const OPTIONS: readonly { mark: AppMark | null; label: string }[] = [
  { mark: null, label: 'Авто' },
  ...APP_MARK_KEYS.map(mark => ({ mark, label: APP_MARK_LABELS[mark] })),
  { mark: APP_MARK_LETTER, label: APP_MARK_LABELS[APP_MARK_LETTER] },
]

export function AppMarkPicker({ value, name, accent, onChange }: {
  value: AppMark | null | undefined
  name: string
  accent?: string
  onChange: (mark: AppMark | null) => void
}) {
  const [open, setOpen] = useState(false)
  const close = useCallback(() => setOpen(false), [])
  const chosen = value ?? null
  const automatic = APP_MARK_LABELS[pickAppIcon({ name })]
  return <>
    <div className={css.field}>
      <AppIcon mark={chosen} name={name} accent={accent} size="lg" />
      <div>
        <strong>Значок приложения</strong>
        <span>{chosen ? APP_MARK_LABELS[chosen] : `Авто: ${automatic}`}</span>
      </div>
      <div className={css.action}><Button variant="secondary" size="sm" onClick={() => setOpen(true)}>Изменить</Button></div>
    </div>
    <Modal title="Значок приложения" open={open} onClose={close}>
      <div className={css.grid}>
        {OPTIONS.map(({ mark, label }) => <button
          type="button"
          key={mark ?? 'auto'}
          className={css.option}
          aria-pressed={chosen === mark}
          aria-label={label}
          onClick={() => { onChange(mark); close() }}
        >
          <AppIcon mark={mark} name={name} accent={accent} size="md" />
          <span>{label}</span>
        </button>)}
      </div>
    </Modal>
  </>
}
