'use client'
import { useEffect, useRef, useState } from 'react'
import { readBuilderV2WorkflowRunsAction, type BuilderV2WorkflowHistory } from '@/app/builder-v2-workflow-actions'
import type { BuilderV2WorkflowRun, BuilderV2WorkflowHistorySource } from '@/lib/builder-v2-workflow-types'
import { BuilderV2WorkflowTrace } from './workflow-feedback'
import { Button, EmptyState, Modal, Segmented } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import ui from './view.module.css'

type HistoryData = Extract<BuilderV2WorkflowHistory, { ok: true }>
type State = { key: string; data: HistoryData | null; busy: boolean; error: string; reset: boolean }

function runWhen(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const day = new Intl.DateTimeFormat('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(date)
  const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(date)
  return `${day}, ${time}`
}

export function BuilderV2WorkflowHistory({ appId, onClose, initialSource = 'author' }: { appId: string; onClose: () => void; initialSource?: BuilderV2WorkflowHistorySource }) {
  const [source, setSource] = useState(initialSource)
  const [selected, setSelected] = useState<BuilderV2WorkflowRun | null>(null)
  const [refresh, setRefresh] = useState(0)
  const key = JSON.stringify([appId, source])
  const generation = useRef(0)
  const lock = useRef(false)
  const [state, setState] = useState<State>({ key: '', data: null, busy: true, error: '', reset: false })
  const visible = state.key === key ? state : { key, data: null, busy: true, error: '', reset: false }
  useEffect(() => {
    const version = ++generation.current
    lock.current = true
    setSelected(null)
    setState({ key, data: null, busy: true, error: '', reset: false })
    void readBuilderV2WorkflowRunsAction(appId, undefined, source)
      .then((result) => {
        if (version !== generation.current) return
        setState(
          result.ok
            ? { key, data: result, busy: false, error: '', reset: false }
            : { key, data: null, busy: false, error: result.error, reset: Boolean(result.reset) },
        )
      })
      .catch(() => {
        if (version === generation.current) setState({ key, data: null, busy: false, error: 'Не удалось загрузить историю. Попробуйте ещё раз.', reset: false })
      })
      .finally(() => {
        if (version === generation.current) lock.current = false
      })
    return () => {
      generation.current++
    }
  }, [appId, source, key, refresh])

  const more = async () => {
    if (lock.current || visible.busy || !visible.data?.next) return
    const version = generation.current
    const previous = visible.data
    lock.current = true
    setState({ ...visible, busy: true, error: '' })
    try {
      const result = await readBuilderV2WorkflowRunsAction(appId, previous.next, source)
      if (version !== generation.current) return
      setState(
        result.ok
          ? {
              key,
              data: {
                ...result,
                runs: [...previous.runs, ...result.runs.filter((run) => !previous.runs.some((old) => old.id === run.id))],
              },
              busy: false,
              error: '',
              reset: false,
            }
          : { key, data: previous, busy: false, error: result.error, reset: Boolean(result.reset) },
      )
    } catch {
      if (version === generation.current) setState({ key, data: previous, busy: false, error: 'Не удалось загрузить историю. Попробуйте ещё раз.', reset: false })
    } finally {
      if (version === generation.current) lock.current = false
    }
  }

  const choose = (next: BuilderV2WorkflowHistorySource) => {
    if (next === source) return
    generation.current++
    setSelected(null)
    setSource(next)
  }

  return (
    <Modal title={selected ? 'Как выполнилось действие' : 'История выполнений'} open onClose={onClose} size="lg" sheet>
      <div className={ui.form}>
        {selected ? (
          <>
            <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(null)}>
              ← К истории
            </Button>
            <strong>{selected.workflowName}</strong>
            {selected.actor ? (
              <p className={ui.hint}>
                {selected.actor.name ? `${selected.actor.name} · ` : ''}
                {selected.actor.email}
              </p>
            ) : null}
            {selected.error ? (
              <p role="alert" className={ui.dataError}>
                {selected.error}
              </p>
            ) : null}
            <BuilderV2WorkflowTrace trace={selected.trace} />
          </>
        ) : (
          <>
            <div className={ui.historyToolbar}>
              <div className={ui.historySegment}>
                <Segmented
                  label="Чьи запуски"
                  fullWidth
                  value={source}
                  onValue={(value) => choose(value as BuilderV2WorkflowHistorySource)}
                  options={[
                    { value: 'author', label: 'Мои действия' },
                    { value: 'published', label: 'В приложении' },
                  ]}
                />
              </div>
              <button
                type="button"
                className={`${ui.stepIconButton} ${ui.historyRefresh}`}
                aria-label="Обновить"
                title="Обновить"
                disabled={visible.busy}
                onClick={() => setRefresh((value) => value + 1)}
              >
                <ProtoIcon name="refresh" size={18} />
              </button>
            </div>
            {!visible.data && visible.busy ? <p role="status">Загружаем историю…</p> : null}
            {visible.data && !visible.data.runs.length ? (
              <div className={ui.historyEmpty}>
                <EmptyState
                  align="center"
                  icon={<ProtoIcon name="history" size={28} />}
                  title="Пока нет запусков"
                  hint={
                    source === 'published'
                      ? 'Пока никто не запускал действия в опубликованном приложении.'
                      : 'Здесь появятся ваши запуски действий. Предпросмотр в историю не записывается.'
                  }
                />
              </div>
            ) : null}
            {visible.data?.runs.map((run) => (
              <article key={run.id} className={ui.workflowRun}>
                <strong>{run.workflowName}</strong>
                {run.actor ? (
                  <span className={ui.runActor}>
                    {run.actor.name ? `${run.actor.name} · ` : ''}
                    {run.actor.email}
                  </span>
                ) : null}
                <span className={ui.hint}>
                  {run.status === 'succeeded' ? 'Выполнено' : 'Ошибка · изменения отменены'} · {runWhen(run.createdAt)}
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => setSelected(run)}>
                  Посмотреть шаги
                </Button>
              </article>
            ))}
            {visible.error ? (
              <>
                <p role="alert" className={ui.dataError}>
                  {visible.error}
                </p>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={visible.busy}
                  onClick={() => (visible.reset || !visible.data?.next ? setRefresh((value) => value + 1) : void more())}
                >
                  {visible.reset ? 'Обновить список' : 'Повторить'}
                </Button>
              </>
            ) : null}
            {visible.data?.next && !visible.error ? (
              <Button type="button" variant="secondary" disabled={visible.busy} onClick={() => void more()}>
                {visible.busy ? 'Загружаем…' : 'Показать ещё'}
              </Button>
            ) : null}
          </>
        )}
      </div>
    </Modal>
  )
}
