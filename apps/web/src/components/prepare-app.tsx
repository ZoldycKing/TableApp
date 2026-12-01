'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { newId } from '@tableapp/schema'
import { createTablesAppAction } from '@/app/app-actions'
import { CheckIcon } from '@phosphor-icons/react'
import { Button, EmptyState, Skeleton, TextField, ruCount } from '@/components/ui'
import { ShellIcon } from '@/components/shell/icons'
import css from './apps-workspace.module.css'

export type PrepareTable = { id: string; name: string; rowCount?: number }

const ACCESS = [
  {
    value: 'business' as const,
    title: 'Для команды',
    hint: 'Сначала доступ будет только у вас. Коллег и права добавите перед публикацией.',
  },
  {
    value: 'personal' as const,
    title: 'Только для меня',
    hint: 'Приложение будет доступно только по вашей почте.',
  },
]

/** One explicit next action, shared by import completion and setup without an app. */
export function PrepareApp({
  tables,
  initialSelected,
  showTitle = true,
  onPendingChange,
}: {
  tables: readonly PrepareTable[]
  initialSelected?: string[]
  showTitle?: boolean
  onPendingChange?: (pending: boolean) => void
}) {
  const [selected, setSelected] = useState(() => initialSelected ?? tables.map(table => table.id))
  const [purpose, setPurpose] = useState<'business' | 'personal'>('business')
  const sources = tables.filter(table => selected.includes(table.id))
  const [name, setName] = useState(sources.length === 1 ? sources[0]!.name : 'Моё приложение')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false), prepared = useRef(new Map<string, string>()), requests = useRef(new Map<string, string>())
  const router = useRouter()
  const allSelected = tables.length > 0 && selected.length === tables.length
  const canSubmit = sources.length > 0 && sources.length <= 20 && Boolean(name.trim())

  const prepare = async () => {
    if (!canSubmit || lock.current) return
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

  if (!tables.length) {
    return (
      <EmptyState
        title="Сначала нужны таблицы"
        hint="Импортируйте данные или соберите экраны с нуля в конструкторе."
        action={(
          <div className={css.submitRow}>
            <Button href="/tables" variant="secondary" size="sm">Импортировать</Button>
            <Button href="/apps/new?builder=1" size="sm">С нуля</Button>
          </div>
        )}
      />
    )
  }

  return (
    <section className={css.panel} aria-label="Приложение на ваших данных" aria-busy={pending}>
      {showTitle ? <h2 className={css.groupLabel} style={{ fontSize: 15 }}>Создайте приложение из таблиц</h2> : null}

      <TextField
        label="Название приложения"
        maxLength={200}
        disabled={pending}
        value={name}
        onChange={event => { setName(event.target.value); setError(null) }}
      />

      <fieldset disabled={pending} className={css.stack} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <legend className={css.groupLabel}>Доступ</legend>
        <div className={css.accessGrid} role="radiogroup" aria-label="Доступ">
          {ACCESS.map(option => (
            <button
              key={option.value}
              type="button"
              role="radio"
              className={css.accessCard}
              aria-label={option.title}
              aria-checked={purpose === option.value}
              onClick={() => { setPurpose(option.value); setError(null) }}
            >
              <p className={css.accessTitle}>{option.title}</p>
              <p className={css.accessHint}>{option.hint}</p>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset disabled={pending} className={css.stack} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
        <div className={css.sectionHead}>
          <legend className={css.groupLabel}>Разделы</legend>
          {tables.length > 1 ? (
            <button
              type="button"
              className={css.sectionSelectAll}
              onClick={() => {
                setSelected(allSelected ? [] : tables.map(table => table.id))
                setError(null)
              }}
            >
              {allSelected ? 'Снять все' : 'Выбрать все'}
            </button>
          ) : null}
        </div>
        <p className={css.hint}>Каждая выбранная таблица станет разделом приложения.</p>
        <ul className={css.sectionList}>
          {tables.map(table => {
            const checked = selected.includes(table.id)
            const rows = table.rowCount ?? 0
            return (
              <li key={table.id}>
                <button
                  type="button"
                  className={css.sectionRow}
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={table.name}
                  onClick={() => {
                    setSelected(current => checked ? current.filter(id => id !== table.id) : [...current, table.id])
                    setError(null)
                  }}
                >
                  <span className={css.check} data-on={checked || undefined} aria-hidden>
                    {checked ? <CheckIcon size={12} weight="bold" /> : null}
                  </span>
                  <span className={css.sectionIcon} aria-hidden>
                    <ShellIcon name="table" className="size-4" />
                  </span>
                  <span className={css.sectionCopy}>
                    <span className={css.sectionName}>{table.name}</span>
                    <span className={css.sectionMeta}>{ruCount(rows, 'запись', 'записи', 'записей')}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </fieldset>

      {error ? <p role="alert" className={css.alert}>{error}</p> : null}

      {pending ? (
        <div className={css.skeletonGrid} aria-hidden>
          <div className={css.skeletonCard}>
            <Skeleton height={18} width="48%" />
            <Skeleton height={12} width="72%" />
            <Skeleton height={36} width="40%" shape="pill" />
          </div>
        </div>
      ) : null}

      <div className={css.submitRow}>
        <Button
          type="button"
          loading={pending}
          disabled={!canSubmit}
          onClick={() => void prepare()}
        >
          Создать приложение
        </Button>
        {!sources.length ? <p className={css.submitHint}>Выберите хотя бы одну таблицу</p> : null}
        {sources.length > 20 ? <p className={css.submitHint}>Не больше 20 таблиц в одном приложении</p> : null}
      </div>
    </section>
  )
}
