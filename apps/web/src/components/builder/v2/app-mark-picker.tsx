'use client'

import { CheckIcon } from '@phosphor-icons/react'
import { useCallback, useId, useMemo, useState } from 'react'
import { APP_MARK_KEYS, APP_MARK_LETTER, type AppMark } from '@tableapp/schema/app-marks'
import { AppIcon } from '@/components/ui/app-icon'
import { TextField } from '@/components/ui/field'
import { Modal } from '@/components/ui/modal'
import { APP_MARK_LABELS, pickAppIcon } from '@/lib/app-icon'
import css from './app-mark-picker.module.css'

const MARK_OPTIONS = APP_MARK_KEYS.map(mark => ({ mark, label: APP_MARK_LABELS[mark] }))

function MarkOption({
  mark, label, hint, pressed, name, accent, onPick,
}: {
  mark: AppMark | null
  label: string
  hint?: string
  pressed: boolean
  name: string
  accent?: string
  onPick: () => void
}) {
  return (
    <button
      type="button"
      className={css.option}
      aria-pressed={pressed}
      aria-label={hint ? `${label}: ${hint}` : label}
      onClick={onPick}
    >
      <AppIcon mark={mark} name={name} accent={accent} size="md" />
      <span className={css.optionLabel}>
        <span>{label}</span>
        {hint ? <small>{hint}</small> : null}
      </span>
      {pressed ? <CheckIcon className={css.check} size={14} weight="bold" aria-hidden /> : null}
    </button>
  )
}

export function AppMarkPicker({ value, name, accent, onChange }: {
  value: AppMark | null | undefined
  name: string
  accent?: string
  onChange: (mark: AppMark | null) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const labelId = useId()
  const close = useCallback(() => { setOpen(false); setQuery('') }, [])
  const chosen = value ?? null
  const automaticKey = pickAppIcon({ name })
  const automatic = APP_MARK_LABELS[automaticKey]
  const chosenLabel = chosen ? APP_MARK_LABELS[chosen] : `Авто: ${automatic}`
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase('ru')
    if (!needle) return MARK_OPTIONS
    return MARK_OPTIONS.filter(({ label }) => label.toLocaleLowerCase('ru').includes(needle))
  }, [query])

  return <div className={css.wrap}>
    <div className={css.field}>
      <span className={css.caption} id={labelId}>Значок приложения</span>
      <button
        type="button"
        className={css.row}
        aria-labelledby={labelId}
        onClick={() => setOpen(true)}
      >
        <AppIcon mark={chosen} name={name} accent={accent} size="xl" />
        <span className={css.name} title={chosenLabel}>{chosenLabel}</span>
        <span className={css.change}>Изменить</span>
      </button>
    </div>
    <Modal title="Значок приложения" open={open} onClose={close} size="lg">
      <div className={css.picker}>
        <TextField
          label="Найти значок"
          labelHidden
          placeholder="Найти значок"
          value={query}
          onChange={event => setQuery(event.target.value)}
          data-autofocus=""
        />
        <div className={css.specials}>
          <MarkOption
            mark={null}
            label="Автоматически"
            hint={automatic}
            pressed={chosen === null}
            name={name}
            accent={accent}
            onPick={() => { onChange(null); close() }}
          />
          <MarkOption
            mark={APP_MARK_LETTER}
            label={APP_MARK_LABELS[APP_MARK_LETTER]}
            pressed={chosen === APP_MARK_LETTER}
            name={name}
            accent={accent}
            onPick={() => { onChange(APP_MARK_LETTER); close() }}
          />
        </div>
        <div className={css.divider} role="separator" />
        <div className={css.grid}>
          {filtered.map(({ mark, label }) => (
            <MarkOption
              key={mark}
              mark={mark}
              label={label}
              pressed={chosen === mark}
              name={name}
              accent={accent}
              onPick={() => { onChange(mark); close() }}
            />
          ))}
        </div>
        {filtered.length === 0 ? <p className={css.empty}>Нет значков с таким названием.</p> : null}
      </div>
    </Modal>
  </div>
}
