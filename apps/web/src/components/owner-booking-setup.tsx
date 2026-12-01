'use client'

import { fieldTimeZone, type App } from '@tableapp/schema'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { setupOwnerBookingMasterAction } from '@/app/owner-booking-actions'
import type { BookingSetupInput } from '@/app/booking-actions'
import type { RuntimeTable } from '@/lib/app-runtime'
import { useUnsaved } from '@/lib/unsaved'
import { Button, Checkbox, Modal, TextField, TimeField } from '@/components/ui'
import css from './apps-workspace.module.css'

const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']

export function OwnerBookingSetup({
  app,
  tables,
  userId,
}: {
  app: App
  tables: Record<string, RuntimeTable>
  userId: string
}) {
  const config = app.booking!
  const services = tables[config.tables.services]?.rows.filter(row => row.data[config.service.active] === true) ?? []
  const masters = tables[config.tables.masters]?.rows.filter(row => row.data[config.master.active] === true) ?? []
  const [adding, setAdding] = useState(false)
  const startField = tables[config.tables.visits]?.fields.find(field => field.id === config.visit.start)
  const defaults: BookingSetupInput = {
    name: '',
    email: '',
    serviceIds: [],
    weekdays: [1, 2, 3, 4, 5],
    start: '09:00',
    end: '18:00',
    breakStart: '',
    breakEnd: '',
    timeZone: startField ? fieldTimeZone(startField) : 'Europe/Moscow',
  }
  const [input, setInput] = useState(defaults)
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null)
  const [pending, transition] = useTransition()
  const submitting = useRef(false)
  const router = useRouter()
  const dirty = JSON.stringify(input) !== JSON.stringify(defaults)
  const draftKey = `tableapp:owner-schedule:${userId}:${app.workspaceId}:${app.id}`
  const [restored, setRestored] = useState(false)
  const [storageAvailable, setStorageAvailable] = useState(true)
  const [leaveHref, setLeaveHref] = useState<string | null>(null)

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey)
      if (raw) {
        const value = JSON.parse(raw) as BookingSetupInput
        if (
          value
          && ['name', 'email', 'start', 'end', 'breakStart', 'breakEnd', 'timeZone'].every(
            key => typeof value[key as keyof BookingSetupInput] === 'string',
          )
          && Array.isArray(value.serviceIds)
          && value.serviceIds.every(id => typeof id === 'string')
          && Array.isArray(value.weekdays)
          && value.weekdays.every(day => Number.isInteger(day) && day >= 0 && day <= 6)
        ) {
          setInput({
            ...value,
            serviceIds: value.serviceIds.filter(id => services.some(service => service.id === id)),
            timeZone: defaults.timeZone,
          })
        }
      }
    } catch {
      setStorageAvailable(false)
    }
    setRestored(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey])

  useEffect(() => {
    if (!restored) return
    try {
      if (dirty) sessionStorage.setItem(draftKey, JSON.stringify(input))
      else sessionStorage.removeItem(draftKey)
    } catch {
      setStorageAvailable(false)
    }
  }, [restored, draftKey, dirty, input])

  useEffect(() => {
    if (!dirty || storageAvailable) return
    const unload = (event: BeforeUnloadEvent) => event.preventDefault()
    const leave = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null
      if (!link) return
      event.preventDefault()
      event.stopPropagation()
      setLeaveHref(link.getAttribute('href'))
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', leave, true)
    return () => {
      window.removeEventListener('beforeunload', unload)
      document.removeEventListener('click', leave, true)
    }
  }, [dirty, storageAvailable])

  useUnsaved(`owner-schedule:${app.id}`, dirty)
  const patch = (value: Partial<BookingSetupInput>) => {
    setInput(current => ({ ...current, ...value }))
    setMessage(null)
  }

  if (masters.length && !adding && !dirty) {
    return (
      <section className={css.setupPanel}>
        <div className={css.setupPanelHead}>
          <h3 className={css.teamTitle}>Мастера</h3>
          <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(true)}>
            Добавить мастера
          </Button>
        </div>
        <ul className={css.panelList}>
          {masters.map(master => (
            <li key={master.id} className={css.memberRow}>
              <div className={css.memberBody}>
                <p className={css.panelName}>{String(master.data[config.master.name] ?? 'Мастер')}</p>
                <p className={css.memberEmail}>
                  {services
                    .filter(service =>
                      Array.isArray(master.data[config.master.services])
                      && (master.data[config.master.services] as unknown[]).includes(service.id),
                    )
                    .map(service => String(service.data[config.service.name]))
                    .join(', ') || 'Услуги пока не выбраны'}
                </p>
              </div>
            </li>
          ))}
        </ul>
        {message ? (
          <p role={message.error ? 'alert' : 'status'} className={message.error ? css.alert : css.hint}>
            {message.text}
          </p>
        ) : null}
      </section>
    )
  }

  return (
    <>
      <form
        className={css.setupPanel}
        aria-busy={pending}
        onSubmit={event => {
          event.preventDefault()
          if (submitting.current) return
          submitting.current = true
          setMessage(null)
          transition(async () => {
            try {
              const result = await setupOwnerBookingMasterAction(app.id, input)
              if (!result.ok) {
                setMessage({ error: true, text: result.error })
                return
              }
              setMessage({
                error: false,
                text: 'Мастер и рабочие часы сохранены. Доступ мастера включится после публикации.',
              })
              setInput(defaults)
              setAdding(false)
              router.refresh()
            } catch {
              setMessage({
                error: true,
                text: 'Не удалось сохранить мастера. Введённые данные остались в форме — повторите сохранение.',
              })
            } finally {
              submitting.current = false
            }
          })
        }}
      >
        <h3 className={css.teamTitle}>Добавьте мастера и график</h3>
        <p className={css.hint}>
          Имя увидят клиенты при записи. После публикации отправьте мастеру ссылку на приложение.
          Он войдёт по указанной почте.
        </p>
        <fieldset disabled={pending || !restored} className={css.setupForm}>
          <div className={css.setupFormGrid}>
            <TextField
              label="Имя мастера"
              required
              maxLength={100}
              value={input.name}
              onChange={event => patch({ name: event.target.value })}
            />
            <TextField
              label="Почта мастера"
              type="email"
              required
              maxLength={254}
              value={input.email}
              onChange={event => patch({ email: event.target.value })}
            />
          </div>

          <fieldset className={css.setupFieldset}>
            <legend className={css.setupLegend}>Какие услуги оказывает</legend>
            <div className={css.setupChecks}>
              {services.map(row => (
                <Checkbox
                  key={row.id}
                  checked={input.serviceIds.includes(row.id)}
                  onChecked={checked =>
                    patch({
                      serviceIds: checked
                        ? [...input.serviceIds, row.id]
                        : input.serviceIds.filter(id => id !== row.id),
                    })
                  }
                  label={`${String(row.data[config.service.name] ?? 'Услуга')} · ${String(row.data[config.service.minutes] ?? '')} мин`}
                />
              ))}
            </div>
            {!services.length ? (
              <p className={css.hint}>Сначала добавьте услуги с ценой и длительностью на шаге «Услуги».</p>
            ) : null}
          </fieldset>

          <fieldset className={css.setupFieldset}>
            <legend className={css.setupLegend}>Рабочие дни</legend>
            <div className={css.setupDayChecks}>
              {days.map((day, index) => (
                <Checkbox
                  key={day}
                  checked={input.weekdays.includes(index)}
                  onChecked={checked =>
                    patch({
                      weekdays: checked
                        ? [...input.weekdays, index]
                        : input.weekdays.filter(item => item !== index),
                    })
                  }
                  label={day}
                />
              ))}
            </div>
          </fieldset>

          <div className={css.setupFormGrid}>
            <TimeField label="Начало смены" value={input.start} onValue={value => patch({ start: value })} />
            <TimeField label="Конец смены" value={input.end} onValue={value => patch({ end: value })} />
          </div>

          <details className={css.setupDetails}>
            <summary>Добавить перерыв</summary>
            <div className={css.setupFormGrid}>
              <TimeField
                label="Начало перерыва"
                value={input.breakStart}
                onValue={value => patch({ breakStart: value })}
              />
              <TimeField
                label="Конец перерыва"
                value={input.breakEnd}
                onValue={value => patch({ breakEnd: value })}
              />
            </div>
            <p className={css.teamFoot}>Если перерыв не нужен, оставьте оба поля пустыми.</p>
          </details>
        </fieldset>

        <p className={css.teamFoot}>
          Часовой пояс: {input.timeZone}. Отдельные даты, выходные и изменения существующего графика
          доступны в таблице «Рабочее время».
        </p>
        {dirty ? (
          <p className={css.teamFoot}>
            {storageAvailable
              ? 'Ввод сохраняется в этой вкладке при переходе между шагами.'
              : 'Хранение черновика в браузере недоступно. Сохраните данные перед переходом.'}
            {' '}
            Чтобы сохранить данные, нажмите «Сохранить мастера и график».
          </p>
        ) : null}
        {message ? (
          <p role={message.error ? 'alert' : 'status'} className={message.error ? css.alert : css.hint}>
            {message.text}
          </p>
        ) : null}
        <div className={css.setupActs}>
          <Button type="submit" size="sm" loading={pending} disabled={!restored || !services.length}>
            Сохранить мастера и график
          </Button>
          {masters.length && !dirty ? (
            <Button type="button" variant="secondary" size="sm" onClick={() => setAdding(false)}>
              Отмена
            </Button>
          ) : null}
        </div>
      </form>

      <Modal
        title="Уйти без сохранения?"
        open={Boolean(leaveHref)}
        onClose={() => setLeaveHref(null)}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setLeaveHref(null)}>
              Остаться
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                const href = leaveHref
                setLeaveHref(null)
                if (href) window.location.assign(href)
              }}
            >
              Уйти
            </Button>
          </>
        )}
      >
        <p className={css.hint}>
          Черновик графика не удалось сохранить в браузере. Перейти и отменить введённые данные?
        </p>
      </Modal>
    </>
  )
}
