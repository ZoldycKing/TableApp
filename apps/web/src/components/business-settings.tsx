'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { BusinessProfile } from '@tableapp/schema'
import { saveBusinessProfileAction } from '@/app/business-actions'
import { Button, Modal, TextField } from '@/components/ui'
import css from './apps-workspace.module.css'

const emptyProfile: BusinessProfile = { name: '', location: '', phone: '' }
const profileKey = (profile: BusinessProfile) => JSON.stringify([profile.name, profile.location, profile.phone])

export function BusinessSettings({ profile, canEdit = true, nextHref, setup = false }: { profile: BusinessProfile | null; canEdit?: boolean; nextHref?: string; setup?: boolean }) {
  const [value, setValue] = useState(profile ?? emptyProfile)
  const [saved, setSaved] = useState(profile ?? emptyProfile)
  const [message, setMessage] = useState<{ kind: 'error' | 'success'; text: string } | null>(null)
  // Explicit busy flag: useTransition pending can lag behind an error alert and leave
  // the form stuck on «Сохраняем…» / disabled, so the user cannot retry.
  const [pending, setPending] = useState(false)
  const [leaveHref, setLeaveHref] = useState<string | null>(null)
  const saving = useRef(false)
  const dirty = canEdit && profileKey(value) !== profileKey(saved)
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const router = useRouter()

  useEffect(() => {
    // A refresh may deliver a new server snapshot while the user is editing.
    // Keep the draft until it is saved or the user agrees to leave it behind.
    if (dirtyRef.current) return
    const incoming = profile ?? emptyProfile
    setValue(incoming)
    setSaved(incoming)
  }, [profile?.name, profile?.location, profile?.phone])

  useEffect(() => {
    if (!dirty) return
    const unload = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return
      event.preventDefault()
      event.returnValue = ''
    }
    const leave = (event: MouseEvent) => {
      if (!dirtyRef.current || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const target = event.target instanceof Element ? event.target : null
      const link = target?.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return
      const destination = new URL(link.href, window.location.href)
      if (destination.protocol !== 'http:' && destination.protocol !== 'https:') return
      // Jumping to another section of the same document does not discard a form.
      if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.search === window.location.search) return
      event.preventDefault()
      event.stopPropagation()
      setLeaveHref(destination.href)
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', leave, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', leave, true)
    }
  }, [dirty])

  const labels = {
    name: setup ? 'Название для пользователей' : 'Название компании',
    location: setup ? 'Адрес или филиал' : 'Адрес или филиал (необязательно)',
    phone: setup ? 'Телефон' : 'Телефон компании (необязательно)',
  } as const

  const field = (key: 'name' | 'location' | 'phone') => (
    <TextField
      key={key}
      label={labels[key]}
      disabled={!canEdit || pending}
      required={key === 'name'}
      maxLength={key === 'name' ? 100 : key === 'location' ? 160 : 40}
      value={value[key]}
      onChange={event => {
        if (!canEdit || pending) return
        setValue({ ...value, [key]: event.target.value })
        setMessage(null)
      }}
    />
  )

  return (
    <>
      <form
        id={setup ? 'setup-business' : undefined}
        aria-busy={pending}
        className={css.stack}
        onSubmit={event => {
          event.preventDefault()
          if (!canEdit || saving.current) return
          if (!dirty) { if (nextHref && saved.name.trim()) router.push(nextHref); return }
          saving.current = true
          setPending(true)
          setMessage(null)
          const snapshot = { name: value.name.trim(), location: value.location.trim(), phone: value.phone.trim() }
          void (async () => {
            try {
              const result = await saveBusinessProfileAction(snapshot)
              if (!result.ok) {
                setMessage({ kind: 'error', text: result.error })
                return
              }
              setValue(snapshot)
              setSaved(snapshot)
              dirtyRef.current = false
              setMessage({ kind: 'success', text: 'Данные компании сохранены' })
              if (nextHref) router.push(nextHref)
              router.refresh()
            } catch {
              setMessage({ kind: 'error', text: 'Не удалось сохранить данные компании. Проверьте соединение и повторите попытку. Введённые данные остались в форме.' })
            } finally {
              saving.current = false
              setPending(false)
            }
          })()
        }}
      >
        {!setup ? (
          <>
            <h2 className={css.rowTitle} style={{ fontSize: 14 }}>Данные компании</h2>
            <p className={css.hint}>Название и контакты видны пользователям приложений этого пространства. После сохранения изменения появятся во всех приложениях.</p>
          </>
        ) : null}
        {!canEdit ? <p className={css.hint}>Изменить данные может владелец или редактор рабочего пространства.</p> : null}
        {setup ? (
          <>
            {field('name')}
            <fieldset className={css.stack} style={{ border: 0, margin: 0, paddingTop: 12, borderTop: '1px solid var(--sc-border)' }}>
              <legend className={css.hint}>Контакты — необязательно</legend>
              {field('location')}
              {field('phone')}
            </fieldset>
          </>
        ) : (
          <div className={css.fields} style={nextHref ? undefined : undefined}>
            {(['name', 'location', 'phone'] as const).map(field)}
          </div>
        )}
        {message ? (
          <p role={message.kind === 'error' ? 'alert' : 'status'} className={message.kind === 'error' ? css.alert : css.hint}>
            {message.text}
          </p>
        ) : dirty ? (
          <p role="status" className={css.hint}>Есть несохранённые изменения</p>
        ) : null}
        {canEdit && !setup ? (
          <div>
            <Button type="submit" size="sm" loading={pending} disabled={!dirty && !nextHref}>
              {nextHref ? 'Сохранить и продолжить' : 'Сохранить данные компании'}
            </Button>
          </div>
        ) : null}
      </form>

      <Modal
        title="Несохранённые данные"
        open={Boolean(leaveHref)}
        onClose={() => setLeaveHref(null)}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setLeaveHref(null)}>
              Остаться
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                if (!leaveHref) return
                const href = leaveHref
                // Drop the draft so dirtyRef stays false across the re-render that closes the modal.
                setSaved(value)
                dirtyRef.current = false
                setLeaveHref(null)
                const destination = new URL(href, window.location.href)
                if (destination.origin === window.location.origin) {
                  router.push(`${destination.pathname}${destination.search}${destination.hash}`)
                  return
                }
                window.location.assign(href)
              }}
            >
              Уйти без сохранения
            </Button>
          </>
        }
      >
        <p className={css.hint}>Данные компании ещё не сохранены. Отменить изменения и перейти на другую страницу?</p>
      </Modal>
    </>
  )
}
