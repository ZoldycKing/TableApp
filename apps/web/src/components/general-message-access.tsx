'use client'

import Link from 'next/link'
import { useId, useRef, useState, useTransition } from 'react'
import { getGeneralMessageAccessAction, setGeneralMessageAccessAction } from '@/app/conversation-actions'
import { Checkbox } from '@/components/ui'
import { ShellIcon } from './shell/icons'
import css from './apps-workspace.module.css'

type Operator = { userId: string; name: string | null; email: string; allowed: boolean }
const FAILURE = 'Не удалось изменить доступ. Попробуйте ещё раз.'

/** Owner-only entry point; the actions independently verify the active business and role. */
export function GeneralMessageAccess() {
  const [open, setOpen] = useState(false)
  const [operators, setOperators] = useState<Operator[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const inFlight = useRef(false)
  const id = useId()

  const load = () => {
    if (inFlight.current) return
    inFlight.current = true
    setError(null)
    setSaved(null)
    startTransition(async () => {
      try {
        const result = await getGeneralMessageAccessAction()
        if (result.ok) setOperators(result.operators)
        else setError(result.error)
      } catch {
        setError('Не удалось загрузить участников команды. Попробуйте ещё раз.')
      } finally {
        inFlight.current = false
      }
    })
  }

  const update = (operator: Operator, allowed: boolean) => {
    if (inFlight.current || operator.allowed === allowed) return
    inFlight.current = true
    setSavingId(operator.userId)
    setError(null)
    setSaved(null)
    startTransition(async () => {
      try {
        const result = await setGeneralMessageAccessAction(operator.userId, allowed)
        if (!result.ok) return setError(result.error)
        // The checkmark changes only after the server confirms the permission.
        setOperators(current => current?.map(item => item.userId === operator.userId ? { ...item, allowed } : item) ?? null)
        setSaved(`${operator.name?.trim() || operator.email}: доступ ${allowed ? 'включён' : 'отключён'}.`)
      } catch {
        setError(FAILURE)
      } finally {
        inFlight.current = false
        setSavingId(null)
      }
    })
  }

  return (
    <section className={css.accessSection} aria-labelledby={`${id}-title`}>
      <button
        type="button"
        id={`${id}-title`}
        aria-expanded={open}
        aria-controls={`${id}-panel`}
        onClick={() => {
          setOpen(previous => !previous)
          if (!open && operators === null) load()
        }}
        className={css.accessToggle}
      >
        <span className={css.teamTitle}>Кто отвечает на общие вопросы</span>
        <ShellIcon name="chevron" className={`${css.accessChevron} ${open ? css.accessChevronOpen : ''}`} />
      </button>
      {open ? (
        <div id={`${id}-panel`} className={css.accessCard} aria-busy={pending}>
          <p id={`${id}-description`} className={css.hint}>
            Владельцы бизнеса и выбранные участники команды. Доступ к перепискам по заказам и записям определяется отдельно.
          </p>
          {operators ? operators.length ? (
            <ul className={css.accessOperators}>
              {operators.map(operator => (
                <li key={operator.userId} className={css.accessOperator}>
                  <Checkbox
                    label={`Разрешить отвечать: ${operator.name?.trim() || operator.email}`}
                    labelHidden
                    checked={operator.allowed}
                    disabled={pending}
                    onChecked={checked => update(operator, checked)}
                  />
                  <span className={css.accessOperatorCopy}>
                    <span className={css.panelName}>{operator.name?.trim() || operator.email}</span>
                    {operator.name?.trim() ? <span className={css.memberEmail}>{operator.email}</span> : null}
                  </span>
                  {savingId === operator.userId ? <span role="status" className={css.panelMeta}>Сохраняем…</span> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className={css.teamFoot}>Пока нет участников с ролью редактора. Владельцы бизнеса уже могут отвечать.</p>
          ) : pending ? <p role="status" className={css.teamFoot}>Загружаем участников…</p> : null}
          {error ? <p role="alert" className={css.alert}>{error}</p> : null}
          {saved ? <p role="status" className={css.noticeOk}>{saved}</p> : null}
          <div className={css.secondaryLinks}>
            <button type="button" disabled={pending} onClick={load} className={css.textLinkButton}>
              {operators === null ? 'Повторить загрузку' : 'Обновить список'}
            </button>
            <Link href="/team" className={css.textLink}>Открыть команду</Link>
          </div>
        </div>
      ) : null}
    </section>
  )
}
