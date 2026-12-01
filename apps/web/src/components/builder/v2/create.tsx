'use client'

import { useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { newId } from '@tableapp/schema'
import { createBuilderV2AppAction } from '@/app/builder-v2-actions'
import { Button, TextField } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export function CreateBuilderV2App() {
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef<string | null>(null)
  const busy = useRef(false)
  const router = useRouter()

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy.current || !name.trim()) return
    busy.current = true
    setPending(true)
    setError('')
    requestId.current ??= newId('app')
    try {
      const result = await createBuilderV2AppAction({ requestId: requestId.current, name })
      if (!result.ok) setError(result.error)
      else {
        router.push(`/apps/${result.appId}`)
        router.refresh()
      }
    } catch {
      setError('Не удалось создать приложение. Проверьте соединение и попробуйте ещё раз.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className={css.panel} aria-busy={pending || undefined}>
      <h2 className={css.groupLabel} style={{ fontSize: 15 }}>Своё приложение с нуля</h2>
      <p className={css.hint}>Добавьте экраны и элементы. Таблицы можно выбрать позже.</p>
      <p className={css.hint}>Предварительная версия: можно собрать экраны и посмотреть свои данные. Действия и публикация будут доступны позже.</p>
      <TextField
        label="Название приложения"
        autoComplete="off"
        required
        maxLength={200}
        value={name}
        onChange={event => setName(event.target.value)}
        placeholder="Например, Мои проекты"
      />
      {error ? <p className={css.alert} role="alert">{error}</p> : null}
      <div>
        <Button type="submit" loading={pending} disabled={!name.trim()}>
          Открыть конструктор
        </Button>
      </div>
    </form>
  )
}
