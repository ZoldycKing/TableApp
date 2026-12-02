'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { APP_TIME_ZONE } from '@tableapp/schema'
import { queueStockCheckAction, saveStockScheduleAction, setStockScheduleActiveAction } from '@/app/stock-automation-actions'
import { STOCK_AUTOMATION_ZONES } from '@/lib/stock-automation-time'
import { Button, EmptyState, Select, TimeField } from '@/components/ui'

type Run = {
  id: string
  trigger: 'schedule' | 'manual'
  status: 'queued' | 'succeeded' | 'failed' | 'cancelled'
  time: string
  checked: number
  createdTasks: number
  attempts: number
  error: string | null
}

function runStatus(run: Run) {
  switch (run.status) {
    case 'succeeded':
      return 'Завершена'
    case 'failed':
      return 'Ошибка'
    case 'cancelled':
      return 'Отменена'
    default:
      return run.attempts ? 'Ожидает повтора' : 'В очереди'
  }
}

function HistoryIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 8v4l2.5 1.5" />
      <path d="M3.05 11a9 9 0 1 1 .5 4" />
      <path d="M3 16v-5h5" />
    </svg>
  )
}

export function StockAutomationPanel({
  appId,
  itemTableId,
  columns,
  settings,
  taskTable,
  runs,
}: {
  appId: string
  itemTableId: string | null
  columns: { id: string; name: string }[]
  settings?: { minimumFieldId: string; localTime: string; timeZone: string; nextRunAt: string | null }
  taskTable?: { id: string; name: string }
  runs: Run[]
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>()
  const defaultMinimum = settings?.minimumFieldId ?? columns.find((column) => column.name === 'Минимальный остаток')?.id ?? ''
  const [minimum, setMinimum] = useState(columns.some((column) => column.id === defaultMinimum) ? defaultMinimum : '')
  const [time, setTime] = useState(settings?.localTime ?? '09:00')
  const [zone, setZone] = useState(settings?.timeZone ?? APP_TIME_ZONE)
  const waiting = runs.some((run) => run.status === 'queued')

  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => router.refresh(), 4000)
    return () => clearInterval(timer)
  }, [waiting, router])

  useEffect(() => {
    const nextMinimum = settings?.minimumFieldId ?? columns.find((column) => column.name === 'Минимальный остаток')?.id ?? ''
    setMinimum(columns.some((column) => column.id === nextMinimum) ? nextMinimum : '')
    setTime(settings?.localTime ?? '09:00')
    setZone(settings?.timeZone ?? APP_TIME_ZONE)
  }, [settings?.minimumFieldId, settings?.localTime, settings?.timeZone, columns])

  const send = (action: () => ReturnType<typeof queueStockCheckAction>, message: string) => {
    if (pending) return
    setFeedback(undefined)
    startTransition(async () => {
      try {
        const result = await action()
        setFeedback(result.ok ? { error: false, text: message } : { error: true, text: result.error })
        if (result.ok) router.refresh()
      } catch {
        setFeedback({ error: true, text: 'Связь с сервером прервалась. Попробуйте ещё раз.' })
      }
    })
  }

  const validMinimum = columns.some((column) => column.id === minimum)
  const canRun = Boolean(itemTableId && taskTable && validMinimum)
  return (
    <div className="space-y-6">
      <section aria-labelledby="stock-check-title" className="rounded-2xl border border-sand-200 bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="stock-check-title" className="text-lg font-semibold">
            Ежедневная проверка остатков
          </h2>
          {settings ? (
            <span className="rounded-full bg-sand-100 px-3 py-1 text-xs text-ink-soft">{settings.nextRunAt ? 'По расписанию' : 'На паузе'}</span>
          ) : null}
        </div>
        <p className="mt-2 max-w-xl text-sm leading-6 text-ink-soft">
          Если остаток равен минимуму или ниже, Scatta создаёт задачу на закупку. Пока задача по товару открыта, новая не появится.
        </p>
        {!itemTableId ? <p className="mt-4 text-sm text-ink-soft">Чтобы настроить или запустить проверку, опубликуйте приложение со складом.</p> : null}
        {itemTableId && !columns.length ? (
          <p className="mt-4 text-sm text-ink-soft">
            Добавьте числовое поле с минимальным остатком в таблицу товаров.{' '}
            <Button href={`/t/${encodeURIComponent(itemTableId)}`} variant="ghost" size="sm">
              Открыть таблицу товаров
            </Button>
          </p>
        ) : null}
        {itemTableId && columns.length > 0 ? (
          <form
            className="mt-5 space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData()
              data.set('minimum', minimum)
              data.set('time', time)
              data.set('zone', zone)
              send(() => saveStockScheduleAction(appId, data), settings ? 'Расписание сохранено.' : 'Ежедневная проверка включена.')
            }}
          >
            <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-3">
              <Select
                label="Поле с минимумом"
                value={minimum}
                onValue={setMinimum}
                placeholder="Выберите поле"
                options={columns.map((column) => ({ value: column.id, label: column.name }))}
              />
              <TimeField label="Время проверки" value={time} onValue={setTime} />
              <Select
                label="Часовой пояс"
                value={zone}
                onValue={setZone}
                options={STOCK_AUTOMATION_ZONES.map(([id, name]) => ({ value: id, label: name }))}
              />
            </fieldset>
            {!settings ? <p className="text-sm text-ink-soft">Для результатов появится таблица «Задачи на закупку».</p> : null}
            <Button type="submit" disabled={pending || !validMinimum} loading={pending}>
              {settings ? 'Сохранить расписание' : 'Включить проверку'}
            </Button>
          </form>
        ) : null}
        {settings ? (
          <div className="mt-5 space-y-3 border-t border-sand-200 pt-4">
            {settings.nextRunAt ? <p className="text-sm text-ink-soft">Следующая проверка — {settings.nextRunAt}</p> : null}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <Button
                type="button"
                variant="secondary"
                className="w-full whitespace-nowrap"
                disabled={pending || (!settings.nextRunAt && !canRun)}
                onClick={() => {
                  const enable = !settings.nextRunAt
                  send(() => setStockScheduleActiveAction(appId, enable), enable ? 'Расписание включено.' : 'Расписание на паузе.')
                }}
              >
                {settings.nextRunAt ? 'Поставить на паузу' : 'Возобновить расписание'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="w-full whitespace-nowrap"
                disabled={pending || !canRun}
                onClick={() => send(() => queueStockCheckAction(appId), 'Проверка поставлена в очередь.')}
              >
                Проверить сейчас
              </Button>
              {taskTable ? (
                <Button href={`/t/${encodeURIComponent(taskTable.id)}`} variant="secondary" className="w-full whitespace-nowrap">
                  Открыть задачи
                </Button>
              ) : (
                <span aria-hidden className="hidden sm:block" />
              )}
            </div>
          </div>
        ) : null}
        {feedback ? (
          <p className={`mt-4 text-sm ${feedback.error ? 'text-red-700' : 'text-accent-700'}`} role={feedback.error ? 'alert' : 'status'}>
            {feedback.text}
          </p>
        ) : null}
      </section>
      {settings ? (
        <section aria-labelledby="stock-history-title" className="rounded-2xl border border-sand-200 bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="stock-history-title" className="text-lg font-semibold">
              История проверок
            </h2>
            <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => router.refresh()}>
              Обновить
            </Button>
          </div>
          {runs.length === 0 ? (
            <div className="py-8">
              <EmptyState
                align="center"
                icon={<HistoryIcon />}
                title="Проверок ещё не было"
                hint="Здесь появится результат первой проверки по расписанию или ручного запуска."
              />
            </div>
          ) : (
            <ol className="mt-4 divide-y divide-sand-200">
              {runs.map((run) => (
                <li key={run.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {run.time} <span className="font-normal text-ink-soft">· {run.trigger === 'manual' ? 'Вручную' : 'По расписанию'}</span>
                    </p>
                    {run.status === 'succeeded' ? (
                      <p className="mt-1 text-ink-soft">
                        Товаров проверено — {run.checked}. Новых задач — {run.createdTasks}.
                      </p>
                    ) : null}
                    {run.error ? <p className="mt-1 text-red-700">{run.error}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-sand-100 px-3 py-1 text-xs text-ink-soft">{runStatus(run)}</span>
                    {run.status === 'failed' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={pending || !canRun}
                        onClick={() => send(() => queueStockCheckAction(appId, run.id), 'Повтор поставлен в очередь.')}
                      >
                        Повторить
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      ) : null}
    </div>
  )
}
