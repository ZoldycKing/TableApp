'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { newId } from '@tableapp/schema'
import { createTablesAppAction } from '@/app/app-actions'
import { Button, Checkbox, RadioGroup, Skeleton, TextField } from '@/components/ui'
import css from './apps-workspace.module.css'

/** One explicit next action, shared by import completion and setup without an app. */
export function PrepareApp({ tables, initialSelected, showTitle = true, onPendingChange }: { tables: readonly { id: string; name: string }[]; initialSelected?: string[]; showTitle?: boolean; onPendingChange?: (pending: boolean) => void }) {
  const [selected, setSelected] = useState(() => initialSelected ?? tables.map(table => table.id))
  const [purpose, setPurpose] = useState<'business' | 'personal'>('business')
  const sources = tables.filter(table => selected.includes(table.id))
  const [name, setName] = useState(sources.length === 1 ? sources[0]!.name : 'Моё приложение')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false), prepared = useRef(new Map<string, string>()), requests = useRef(new Map<string, string>())
  const router = useRouter()
  const prepare = async () => {
    if (!sources.length || !name.trim() || lock.current) return
    lock.current = true; setPending(true); onPendingChange?.(true); setError(null)
    try {
      const key = JSON.stringify([purpose, name.trim(), sources.map(table => table.id)])
      let id = prepared.current.get(key)
      if (!id) {
        const requestId = requests.current.get(key) ?? newId('app')
        requests.current.set(key, requestId)
        const result = await createTablesAppAction({ tableIds: sources.map(table => table.id), name: name.trim(), requestId, purpose })
        if (!result.ok) { setError(result.error); return }
        id = result.appId; prepared.current.set(key, id)
      }
      router.push(`/apps/${encodeURIComponent(id)}`)
    } catch { setError('Не удалось подготовить приложение. Данные уже сохранены. Попробуйте ещё раз.') }
    finally { lock.current = false; setPending(false); onPendingChange?.(false) }
  }
  if (!tables.length) return null
  return (
    <section className={css.panel} aria-label="Приложение на ваших данных" aria-busy={pending}>
      {showTitle ? <h2 className={css.rowTitle}>Создайте приложение из таблиц</h2> : null}
      <p className={css.hint}>Каждая выбранная таблица станет разделом приложения.</p>

      <fieldset disabled={pending} className={css.stack} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <legend className={css.rowMeta} style={{ fontWeight: 500, color: 'var(--sc-text)' }}>Кто будет пользоваться</legend>
        <RadioGroup
          label="Кто будет пользоваться"
          value={purpose}
          onValue={(value) => { setPurpose(value as 'business' | 'personal'); setError(null) }}
          options={[
            { value: 'business', label: 'Для команды' },
            { value: 'personal', label: 'Только для меня' },
          ]}
        />
      </fieldset>

      <p className={css.hint}>
        {purpose === 'business'
          ? 'Сначала доступ будет только у вас. Коллег и их права добавите в настройках перед публикацией.'
          : 'Приложение будет доступно только по вашей почте.'}
      </p>

      <TextField
        label="Название приложения"
        maxLength={200}
        disabled={pending}
        value={name}
        onChange={event => { setName(event.target.value); setError(null) }}
      />

      {tables.length > 1 ? (
        <fieldset disabled={pending} className={css.choiceGrid} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <legend className={css.rowMeta} style={{ fontWeight: 500, color: 'var(--sc-text)' }}>Разделы приложения</legend>
          {tables.map(table => (
            <Checkbox
              key={table.id}
              label={table.name}
              checked={selected.includes(table.id)}
              onChecked={(checked) => {
                setSelected(current => checked ? [...current, table.id] : current.filter(id => id !== table.id))
                setError(null)
              }}
            />
          ))}
        </fieldset>
      ) : (
        <p className={css.hint}>Раздел: <strong style={{ color: 'var(--sc-text)', fontWeight: 500 }}>{tables[0]!.name}</strong></p>
      )}

      {error ? <p role="alert" className={css.alert}>{error}</p> : null}
      {!sources.length || sources.length > 20 ? <p className={css.hint}>Выберите от 1 до 20 таблиц для приложения.</p> : null}

      {pending ? (
        <div className={css.skeletonList} aria-hidden>
          <div className={css.skeletonRow}>
            <Skeleton height={18} width="48%" />
            <Skeleton height={12} width="72%" />
            <Skeleton height={36} width="40%" shape="pill" />
          </div>
        </div>
      ) : null}

      <div>
        <Button
          type="button"
          loading={pending}
          disabled={!sources.length || !name.trim() || sources.length > 20}
          onClick={() => void prepare()}
        >
          Создать приложение
        </Button>
      </div>
    </section>
  )
}
