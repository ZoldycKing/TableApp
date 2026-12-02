'use client'

import { dateInstant, fieldTimeZone, instantToWallClock, isComputed, parseCellValue, type Attachment, type Field } from '@tableapp/schema'
import { formatPhone } from '@tableapp/import'
import { QuestionIcon } from '@phosphor-icons/react'
import { IconCheck, IconChevronDown, IconChevronLeft, IconChevronUp, IconDots, IconPlus } from '@tabler/icons-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import type { ActionResult } from '@/app/actions'
import { FileUpload } from '@/components/file-upload'
import { Avatar, Button, Checkbox, DateField, Modal, Select, TextField, TimeField } from '@/components/ui'
import {
  builderV2FormatMoneyGrouped,
  builderV2IsMoneyFieldLabel,
  builderV2MoneyInputChange,
  builderV2ParseMoneyInput,
} from '@/lib/builder-v2-money'
import { hasCrmCardFields, recordCardFields } from '@/lib/record-list-card'
import { cellText, type TitleIndex } from '@/lib/table-export'
import { parseEditorValue } from '@/lib/table-editor-values'
import type { RecordSummary } from '@/lib/table-record-summary'
import type { TableRow } from '@/lib/table-store'
import { useUnsaved } from '@/lib/unsaved'
import { useVirtualRows } from '@/lib/use-virtual-rows'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { personLabel } from '@/lib/workspace-people'
import { ChoiceChip } from './grid/cell-content'
import css from './table-records-editor.module.css'

const INPUT = 'w-full min-w-0 rounded-lg border border-[var(--color-border-subtle)] bg-surface px-3 py-2 text-base outline-none transition-colors focus:border-accent-400 focus:ring-2 focus:ring-accent-200 sm:text-sm'

type RowWithCreated = TableRow & { createdAt?: string }

type Props = {
  rows: TableRow[]
  allRows?: TableRow[]
  fields: Field[]
  titleField?: Field
  recordSummary?: RecordSummary
  selectedRowId: string | null
  relatedTitles: TitleIndex
  readOnly: boolean
  adding?: boolean
  onSelect: (id: string | null) => void
  onAdd: () => void
  onSave: (rowId: string, fieldId: string, value: unknown, base: unknown) => Promise<ActionResult>
  onDirtyChange: (dirty: boolean) => void
  registerLeaveGuard?: (guard: (() => Promise<boolean>) | null) => void
  actions?: (row: TableRow) => ReactNode
  onSaveRow?: (rowId: string, data: Record<string, unknown>, base: Record<string, unknown>) => Promise<ActionResult>
  newRowId?: string | null
  hideAdd?: boolean
  onCancelNew?: () => void
  onSavingChange?: (saving: boolean) => void
  people?: WorkspacePerson[]
  tableName?: string
  onDelete?: (rowId: string) => void
  onAddField?: () => void
  focusFieldId?: string | null
}

/** The record and grid editors share row IDs, server writes and conflict bases. */
export function TableRecordsEditor({
  rows,
  allRows,
  fields,
  titleField,
  recordSummary,
  selectedRowId,
  relatedTitles,
  readOnly,
  adding,
  onSelect,
  onAdd,
  onSave,
  onDirtyChange,
  registerLeaveGuard,
  actions,
  onSaveRow,
  newRowId,
  hideAdd,
  onCancelNew,
  onSavingChange,
  people = [],
  tableName,
  onDelete,
  onAddField,
  focusFieldId,
}: Props) {
  const current = (allRows ?? rows).find(row => row.id === selectedRowId)
  const lastSelected = useRef<TableRow | null>(null)
  const rowButtons = useRef(new Map<string, HTMLButtonElement>())
  const listRoot = useRef<HTMLDivElement>(null)
  const [focusedRow, setFocusedRow] = useState<string | null>(null)
  const virtualKeys = useMemo(() => rows.map(row => row.id), [rows])
  const virtual = useVirtualRows(listRoot, virtualKeys, 86, [rows.findIndex(row => row.id === selectedRowId), rows.findIndex(row => row.id === focusedRow)])
  const listHeading = useRef<HTMLHeadingElement>(null)
  const previousSelection = useRef(selectedRowId)
  if (current) lastSelected.current = current
  const selected = current ?? (lastSelected.current?.id === selectedRowId ? lastSelected.current : undefined)
  const unavailable = !!selected && !current
  const preferred = recordSummary?.fieldIds.flatMap(id => {
    const field = fields.find(field => field.id === id && field.id !== titleField?.id)
    return field ? [field] : []
  })
  const details = preferred?.length ? preferred.slice(0, 2) : fields.filter(field => field.id !== titleField?.id).slice(0, 2)
  const unitField = fields.find(field => field.id === recordSummary?.unitFieldId)
  const useCrmCards = hasCrmCardFields(fields, titleField?.id)
  const crm = useCrmCards ? recordCardFields(fields, titleField?.id) : null
  const selectedIndex = selected ? rows.findIndex(row => row.id === selected.id) : -1

  useEffect(() => {
    const previous = previousSelection.current
    previousSelection.current = selectedRowId
    if (selectedRowId !== null || previous === null) return
    const destination = rowButtons.current.get(previous) ?? listHeading.current
    destination?.focus({ preventScroll: true })
    destination?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedRowId])

  const goRelative = (step: number) => {
    if (selectedIndex < 0) return
    const next = selectedIndex + step
    if (next < 0 || next >= rows.length) return
    onSelect(rows[next]!.id)
  }

  return (
    <section className={css.shell}>
      <aside aria-label="Записи таблицы" className={`${css.list} ${selected ? 'hidden lg:block' : ''}`}>
        <div className={css.listHead}>
          <h2
            ref={listHeading}
            tabIndex={-1}
            className="scroll-mt-20 rounded text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent-400"
          >
            Записи <span className="font-normal text-ink-muted">{rows.length}</span>
          </h2>
          {!readOnly && !hideAdd ? (
            <Button type="button" size="sm" variant="secondary" disabled={adding} onClick={onAdd}>
              {adding ? 'Добавление…' : '+ Запись'}
            </Button>
          ) : null}
        </div>
        <div ref={listRoot} onScroll={virtual.onScroll} className={css.listScroll}>
          {rows.length ? (
            virtual.items.map((item, i) => {
              const row = rows[item.index]!
              const index = item.index
              const previous = virtual.items[i - 1]
              const gap = item.start - (previous ? previous.start + previous.size : 0)
              const title = titleField
                ? cellText(titleField, row.data[titleField.id], relatedTitles) || `Запись ${index + 1}`
                : `Запись ${index + 1}`
              return (
                <Fragment key={row.id}>
                  {gap > 0 ? <div aria-hidden="true" style={{ height: gap }} /> : null}
                  <button
                    onFocus={() => setFocusedRow(row.id)}
                    onKeyDown={event => {
                      const step =
                        event.key === 'ArrowDown'
                          ? 1
                          : event.key === 'ArrowUp'
                            ? -1
                            : event.key === 'Tab' && virtual.enabled
                              ? event.shiftKey
                                ? -1
                                : 1
                              : 0
                      if (!step || index + step < 0 || index + step >= rows.length) return
                      event.preventDefault()
                      const next = rows[index + step]!.id
                      setFocusedRow(next)
                      requestAnimationFrame(() => {
                        const button = rowButtons.current.get(next)
                        button?.focus()
                        button?.scrollIntoView?.({ block: 'nearest' })
                      })
                    }}
                    data-virtual-key={row.id}
                    ref={element => {
                      virtual.measure(element)
                      if (element) rowButtons.current.set(row.id, element)
                      else rowButtons.current.delete(row.id)
                    }}
                    type="button"
                    aria-current={selected?.id === row.id ? 'true' : undefined}
                    onClick={() => onSelect(row.id)}
                    className={css.card}
                  >
                    {crm ? (
                      <CrmCardBody
                        title={title}
                        row={row}
                        crm={crm}
                        relatedTitles={relatedTitles}
                      />
                    ) : (
                      <>
                        <span className={css.cardName}>{title}</span>
                        {details.map(field => (
                          <span key={field.id} className="mt-1 flex items-baseline justify-between gap-3 text-xs text-ink-soft">
                            <span className="min-w-0 truncate">{field.name}: </span>
                            <span className="shrink-0 font-medium text-ink">
                              {cellText(field, row.data[field.id], relatedTitles) || '—'}
                              {unitField && preferred?.some(item => item.id === field.id) && row.data[field.id] != null
                                ? ` ${cellText(unitField, row.data[unitField.id], relatedTitles)}`
                                : ''}
                            </span>
                          </span>
                        ))}
                      </>
                    )}
                  </button>
                </Fragment>
              )
            })
          ) : (
            <p className="px-3 py-8 text-sm text-ink-muted">
              Записей нет. {readOnly ? 'Попробуйте изменить поиск.' : 'Добавьте первую запись или измените поиск.'}
            </p>
          )}
          {virtual.items.length && virtual.total > virtual.items.at(-1)!.start + virtual.items.at(-1)!.size ? (
            <div aria-hidden="true" style={{ height: virtual.total - virtual.items.at(-1)!.start - virtual.items.at(-1)!.size }} />
          ) : null}
        </div>
      </aside>
      <div className={`${css.panel} ${selected ? '' : 'hidden lg:block'}`} data-open={selected ? 'true' : undefined}>
        {selected ? (
          <RecordForm
            key={selected.id}
            row={selected as RowWithCreated}
            fields={fields}
            titleField={titleField}
            relatedTitles={relatedTitles}
            readOnly={readOnly}
            creating={adding}
            unavailable={unavailable}
            onSave={onSave}
            onSaveRow={onSaveRow}
            isNew={selected.id === newRowId}
            onCancelNew={onCancelNew}
            onDirtyChange={onDirtyChange}
            onSavingChange={onSavingChange}
            registerLeaveGuard={registerLeaveGuard}
            onBack={() => onSelect(null)}
            actions={unavailable || selected.id === newRowId ? undefined : actions?.(selected)}
            people={people}
            tableName={tableName}
            onDelete={onDelete}
            onAddField={onAddField}
            focusFieldId={focusFieldId}
            navIndex={selectedIndex}
            navTotal={rows.length}
            onNavPrev={() => goRelative(-1)}
            onNavNext={() => goRelative(1)}
          />
        ) : (
          <div className={css.empty}>
            <p>Выберите запись, чтобы {readOnly ? 'посмотреть все поля' : 'посмотреть и изменить её поля'}.</p>
            {!readOnly ? (
              <Button type="button" variant="secondary" disabled={adding} onClick={onAdd} className="mt-4">
                Новая запись
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

function CrmCardBody({
  title,
  row,
  crm,
  relatedTitles,
}: {
  title: string
  row: TableRow
  crm: ReturnType<typeof recordCardFields>
  relatedTitles: TitleIndex
}) {
  const statusChoice =
    crm.status?.type === 'single_select'
      ? crm.status.options.choices.find(choice => choice.id === row.data[crm.status!.id])
      : undefined
  const deadline = crm.deadline ? cellText(crm.deadline, row.data[crm.deadline.id], relatedTitles) : ''
  const amount = crm.amount ? cellText(crm.amount, row.data[crm.amount.id], relatedTitles) : ''
  const paid = crm.paid ? row.data[crm.paid.id] === true : false
  const metaParts = [deadline, amount].filter(Boolean)

  return (
    <>
      <span className={css.cardTitle}>
        <span className={css.cardName}>{title}</span>
        {statusChoice ? <ChoiceChip name={statusChoice.name} color={statusChoice.color} /> : null}
      </span>
      {(metaParts.length > 0 || paid) ? (
        <span className={css.cardMeta}>
          {metaParts.map((part, index) => (
            <Fragment key={index}>
              {index > 0 ? <span aria-hidden>·</span> : null}
              <span>{part}</span>
            </Fragment>
          ))}
          {paid ? (
            <>
              {metaParts.length ? <span aria-hidden>·</span> : null}
              <span className={css.paidBadge}>
                <IconCheck size={12} stroke={2.5} aria-hidden />
                Оплачено
              </span>
            </>
          ) : null}
        </span>
      ) : null}
    </>
  )
}

function RecordForm({
  row,
  fields,
  titleField,
  relatedTitles,
  readOnly,
  creating,
  unavailable = false,
  onSave,
  onSaveRow,
  isNew = false,
  onCancelNew,
  onDirtyChange,
  onSavingChange,
  registerLeaveGuard,
  onBack,
  actions,
  people,
  tableName,
  onDelete,
  onAddField,
  focusFieldId,
  navIndex,
  navTotal,
  onNavPrev,
  onNavNext,
}: {
  row: RowWithCreated
  fields: Field[]
  titleField?: Field
  relatedTitles: TitleIndex
  readOnly: boolean
  creating?: boolean
  unavailable?: boolean
  onSave: Props['onSave']
  onSaveRow?: Props['onSaveRow']
  isNew?: boolean
  onCancelNew?: () => void
  onDirtyChange: Props['onDirtyChange']
  onSavingChange?: Props['onSavingChange']
  registerLeaveGuard?: Props['registerLeaveGuard']
  onBack: () => void
  actions?: ReactNode
  people: WorkspacePerson[]
  tableName?: string
  onDelete?: (rowId: string) => void
  onAddField?: () => void
  focusFieldId?: string | null
  navIndex: number
  navTotal: number
  onNavPrev: () => void
  onNavNext: () => void
}) {
  const [draft, setDraft] = useState<Record<string, unknown>>(row.data)
  const [helpField, setHelpField] = useState<Field | null>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const moreRoot = useRef<HTMLDivElement>(null)
  const moreMenuId = useId()
  useEffect(() => {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 1023px)').matches) {
      container.current?.scrollIntoView?.({ block: 'start' })
    }
  }, [row.id])
  useEffect(() => {
    if (!moreOpen) return
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !moreRoot.current?.contains(event.target)) setMoreOpen(false)
    }
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setMoreOpen(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [moreOpen])

  useEffect(() => {
    if (!focusFieldId || !container.current) return
    const root = container.current.querySelector(`[data-field-control="${focusFieldId}"]`)
    const focusable = root?.querySelector<HTMLElement>(
      'input, textarea, button, select, [tabindex]:not([tabindex="-1"])',
    )
    focusable?.focus({ preventScroll: true })
  }, [focusFieldId, row.id])

  const [changed, setChanged] = useState<Set<string>>(new Set())
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [uploads, setUploads] = useState<Set<string>>(new Set())
  const uploading = uploads.size > 0
  const base = useRef(row.data)
  const draftRef = useRef(draft)
  draftRef.current = draft
  const revisions = useRef<Record<string, number>>({})
  const dirtyRef = useRef(changed)
  const savingRef = useRef(new Set<string>())
  dirtyRef.current = changed
  const dirty = changed.size > 0 || saving.size > 0 || uploading || isNew
  const busy = saving.size > 0 || uploading
  useEffect(() => {
    onSavingChange?.(busy)
    return () => onSavingChange?.(false)
  }, [busy, onSavingChange])
  useUnsaved(`record-form:${row.id}`, dirty)
  useEffect(() => {
    onDirtyChange(dirty)
    return () => onDirtyChange(false)
  }, [dirty, onDirtyChange])
  useEffect(() => {
    setDraft(current => {
      const next = { ...current }
      for (const field of fields) if (!dirtyRef.current.has(field.id) && !savingRef.current.has(field.id)) next[field.id] = row.data[field.id]
      return next
    })
    for (const field of fields) if (!dirtyRef.current.has(field.id) && !savingRef.current.has(field.id)) base.current = { ...base.current, [field.id]: row.data[field.id] }
  }, [row.data, fields])

  const change = (field: Field, value: unknown) => {
    if (readOnly) return
    draftRef.current = { ...draftRef.current, [field.id]: value }
    setDraft(draftRef.current)
    revisions.current[field.id] = (revisions.current[field.id] ?? 0) + 1
    dirtyRef.current = new Set(dirtyRef.current).add(field.id)
    setChanged(new Set(dirtyRef.current))
    setErrors(current => {
      const next = { ...current }
      delete next[field.id]
      return next
    })
  }

  const save = async (field: Field) => {
    if (readOnly || creating || !dirtyRef.current.has(field.id) || savingRef.current.has(field.id)) return
    if (unavailable) {
      setErrors(current => ({
        ...current,
        [field.id]: 'Запись больше недоступна. Введённое сохранено на экране — скопируйте его перед выходом.',
      }))
      return
    }
    const revision = revisions.current[field.id] ?? 0
    let value: unknown
    try {
      const raw = draftRef.current[field.id]
      if (field.type === 'number' && typeof raw === 'string' && raw.trim()) {
        const parsed = Number(raw.trim().replace(/\s/g, '').replace(',', '.'))
        if (!Number.isFinite(parsed)) throw new Error('Введите число, например 1 250,50.')
        value = parseCellValue(field, parsed)
      } else value = parseCellValue(field, raw === '' ? null : raw)
    } catch (error) {
      setErrors(current => ({ ...current, [field.id]: error instanceof Error ? error.message : 'Проверьте значение поля.' }))
      return
    }
    savingRef.current.add(field.id)
    setSaving(new Set(savingRef.current))
    try {
      const result = await onSave(row.id, field.id, value, base.current[field.id] ?? null)
      if (!result.ok) {
        setErrors(current => ({ ...current, [field.id]: result.error }))
        return
      }
      base.current = { ...base.current, [field.id]: value }
      if ((revisions.current[field.id] ?? 0) !== revision) return
      draftRef.current = { ...draftRef.current, [field.id]: value }
      setDraft(current => ({ ...current, [field.id]: value }))
      dirtyRef.current = new Set(dirtyRef.current)
      dirtyRef.current.delete(field.id)
      setChanged(new Set(dirtyRef.current))
      setErrors(current => {
        const next = { ...current }
        delete next[field.id]
        return next
      })
    } catch {
      setErrors(current => ({
        ...current,
        [field.id]: 'Не удалось сохранить. Введённое осталось здесь — попробуйте ещё раз.',
      }))
    } finally {
      savingRef.current.delete(field.id)
      setSaving(new Set(savingRef.current))
    }
  }

  const flush = useRef<() => Promise<boolean>>(async () => true)
  flush.current = async () => {
    if (readOnly) return true
    if (uploading || creating || unavailable) return false
    if (onSaveRow) {
      if (savingRef.current.size) return false
      const selected = fields.filter(field => !isComputed(field.type) && (dirtyRef.current.has(field.id) || isNew))
      if (!selected.length) return true
      const values: Record<string, unknown> = {}
      const bases: Record<string, unknown> = {}
      const savedRevisions: Record<string, number> = {}
      const invalid: Record<string, string> = {}
      for (const field of selected) {
        try {
          values[field.id] = parseEditorValue(field, draftRef.current[field.id] ?? null)
          bases[field.id] = base.current[field.id] ?? null
          savedRevisions[field.id] = revisions.current[field.id] ?? 0
        } catch (cause) {
          invalid[field.id] = cause instanceof Error ? cause.message : 'Проверьте значение.'
        }
      }
      if (Object.keys(invalid).length) {
        setErrors(invalid)
        return false
      }
      savingRef.current = new Set(selected.map(field => field.id))
      setSaving(new Set(savingRef.current))
      try {
        const result = await onSaveRow(row.id, values, bases)
        if (!result.ok) {
          setErrors({ [selected[0]!.id]: result.error })
          return false
        }
        for (const field of selected) {
          base.current = { ...base.current, [field.id]: values[field.id] }
          if ((revisions.current[field.id] ?? 0) !== savedRevisions[field.id]) continue
          dirtyRef.current = new Set(dirtyRef.current)
          dirtyRef.current.delete(field.id)
          draftRef.current = { ...draftRef.current, [field.id]: values[field.id] }
        }
        setChanged(new Set(dirtyRef.current))
        setDraft(draftRef.current)
        setErrors({})
        return dirtyRef.current.size === 0
      } catch {
        setErrors({ [selected[0]!.id]: 'Не удалось сохранить запись. Введённое осталось в форме.' })
        return false
      } finally {
        savingRef.current = new Set()
        setSaving(new Set())
      }
    }
    for (const field of fields) await save(field)
    while (savingRef.current.size) await new Promise(resolve => setTimeout(resolve, 25))
    return dirtyRef.current.size === 0
  }

  useEffect(() => {
    registerLeaveGuard?.(() => flush.current())
    return () => registerLeaveGuard?.(null)
  }, [registerLeaveGuard])

  // Autosave atomic patches ~450ms after the last dirty change.
  useEffect(() => {
    if (!onSaveRow || readOnly || creating || unavailable) return
    if (!changed.size && !isNew) return
    if (saving.size > 0 || uploading) return
    const timer = window.setTimeout(() => {
      void flush.current()
    }, 450)
    return () => window.clearTimeout(timer)
  }, [changed, isNew, onSaveRow, readOnly, creating, unavailable, saving.size, uploading])

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void flush.current()
      }
    }
    const node = container.current
    node?.addEventListener('keydown', onKey)
    return () => node?.removeEventListener('keydown', onKey)
  }, [row.id])

  const discard = () => {
    if (isNew && onCancelNew) {
      onCancelNew()
      return
    }
    draftRef.current = row.data
    setDraft(row.data)
    base.current = row.data
    dirtyRef.current = new Set()
    setChanged(new Set())
    setErrors({})
  }

  const revertField = (field: Field) => {
    draftRef.current = { ...draftRef.current, [field.id]: row.data[field.id] }
    setDraft(draftRef.current)
    base.current = { ...base.current, [field.id]: row.data[field.id] }
    dirtyRef.current = new Set(dirtyRef.current)
    dirtyRef.current.delete(field.id)
    setChanged(new Set(dirtyRef.current))
    setErrors(current => {
      const next = { ...current }
      delete next[field.id]
      return next
    })
  }

  const titleValue = titleField ? cellText(titleField, draft[titleField.id] ?? row.data[titleField.id], relatedTitles).trim() : ''
  const headingText = titleValue || (isNew ? 'Новая запись' : titleField ? 'Без названия' : 'Запись')
  const created = formatCreatedAt(row.createdAt)
  const statusSaved =
    !readOnly && !creating && saving.size === 0 && !uploading && Object.keys(errors).length === 0 && changed.size === 0 && !isNew
  const statusBusy = saving.size > 0 || uploading
  const statusText = readOnly
    ? 'Только просмотр'
    : creating
      ? 'Создание записи…'
      : statusBusy
        ? 'Сохранение…'
        : Object.keys(errors).length || changed.size || isNew
          ? 'Есть несохранённые изменения'
          : 'Сохранено'
  const canPrev = navIndex > 0
  const canNext = navIndex >= 0 && navIndex < navTotal - 1
  const showDirtyActions = !readOnly && (changed.size > 0 || isNew)
  const showMore = !readOnly && onDelete && !isNew
  const formId = `record-form-${row.id}`

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
    const next =
      event.key === 'j' || event.key === 'J' || (event.altKey && event.key === 'ArrowDown')
        ? 1
        : event.key === 'k' || event.key === 'K' || (event.altKey && event.key === 'ArrowUp')
          ? -1
          : 0
    if (!next) return
    event.preventDefault()
    if (next > 0) onNavNext()
    else onNavPrev()
  }

  return (
    <div ref={container} className={css.panelScroll} onKeyDown={onPanelKeyDown}>
      <header className={css.panelHead}>
        <div className={css.titleBlock}>
          <div className={css.titleRow}>
            <button type="button" className={css.backBtn} aria-label="Назад" onClick={onBack}>
              <IconChevronLeft size={18} aria-hidden />
            </button>
            <h2 className={`${css.panelTitle} min-w-0 flex-1`}>{headingText}</h2>
            {navTotal > 0 && navIndex >= 0 ? (
              <div className={css.nav} aria-label="Навигация по записям">
                <button type="button" className={css.navBtn} aria-label="Предыдущая запись" disabled={!canPrev} onClick={onNavPrev}>
                  <IconChevronUp size={16} aria-hidden />
                </button>
                <span className={css.navCount}>
                  {navIndex + 1} из {navTotal}
                </span>
                <button type="button" className={css.navBtn} aria-label="Следующая запись" disabled={!canNext} onClick={onNavNext}>
                  <IconChevronDown size={16} aria-hidden />
                </button>
              </div>
            ) : null}
            {showMore ? (
              <div ref={moreRoot} className={css.moreWrap}>
                <button
                  type="button"
                  className={css.moreBtn}
                  aria-label="Действия с записью"
                  aria-haspopup="menu"
                  aria-expanded={moreOpen}
                  aria-controls={moreMenuId}
                  onClick={() => setMoreOpen(open => !open)}
                >
                  <IconDots size={16} aria-hidden />
                </button>
                {moreOpen ? (
                  <div id={moreMenuId} role="menu" className={css.moreMenu}>
                    <button
                      type="button"
                      role="menuitem"
                      className={css.danger}
                      disabled={creating || busy}
                      onClick={() => {
                        setMoreOpen(false)
                        onDelete?.(row.id)
                      }}
                    >
                      Удалить запись
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
          <p className={css.panelSub} role="status" aria-live="polite">
            {tableName ? <span>{tableName}</span> : null}
            {tableName && created ? <span aria-hidden> · </span> : null}
            {created ? <span>создано {created}</span> : null}
            {(tableName || created) && statusText ? <span aria-hidden> · </span> : null}
            {statusSaved ? (
              <span className={css.savedMark}>
                <IconCheck size={12} stroke={2.5} aria-hidden />
                Сохранено
              </span>
            ) : statusText ? (
              <span>{statusText}</span>
            ) : null}
          </p>
        </div>
        {showDirtyActions ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              form={formId}
              variant="secondary"
              disabled={unavailable || creating || uploading || (!!onSaveRow && saving.size > 0)}
            >
              {onSaveRow && saving.size ? 'Сохранение…' : 'Сохранить'}
            </Button>
            <Button type="button" variant="secondary" onClick={discard} disabled={creating || saving.size > 0 || uploading}>
              Отменить изменения
            </Button>
          </div>
        ) : null}
      </header>
      {unavailable ? (
        <p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Эта запись удалена или больше недоступна. Ваш ввод остался здесь. Скопируйте нужные значения перед выходом; сохранить их в эту запись уже нельзя.
        </p>
      ) : null}
      {actions}
      <form
        id={formId}
        onSubmit={event => {
          event.preventDefault()
          void flush.current()
        }}
      >
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          {fields.map(field => {
            const locked = readOnly || isComputed(field.type)
            const id = `record-${row.id}-${field.id}`
            const fieldError = errors[field.id]
            return (
              <fieldset
                key={field.id}
                disabled={creating || saving.has(field.id)}
                onBlurCapture={event => {
                  if (!onSaveRow && !event.currentTarget.contains(event.relatedTarget as Node | null)) void save(field)
                }}
                className={`relative min-w-0 ${field.type === 'long_text' || field.type === 'image' || field.type === 'attachment' ? 'xl:col-span-2' : ''} ${fieldError ? 'rounded-lg bg-red-50/30 p-2' : ''}`}
              >
                <legend id={`${id}-label`} className="px-1 text-sm font-medium">
                  {field.name}
                </legend>
                {field.description ? (
                  <button
                    type="button"
                    aria-label={`Подсказка к полю «${field.name}»`}
                    className="absolute -top-8 right-0 inline-flex size-8 items-center justify-center rounded-full text-ink-muted hover:bg-sand-100 focus-visible:outline-2 focus-visible:outline-accent-400"
                    onClick={() => setHelpField(field)}
                  >
                    <QuestionIcon size={16} aria-hidden />
                  </button>
                ) : null}
                {locked ? (
                  <p className="whitespace-pre-wrap break-words text-sm text-ink-muted">
                    {cellText(field, row.data[field.id], relatedTitles) || 'Не заполнено'}
                  </p>
                ) : (
                  <div data-field-control={field.id}>
                    <RecordControl
                      id={id}
                      field={field}
                      value={draft[field.id]}
                      relatedTitles={relatedTitles}
                      people={people}
                      invalid={!!fieldError}
                      onChange={value => change(field, value)}
                      onBusyChange={busy =>
                        setUploads(current => {
                          const next = new Set(current)
                          if (busy) next.add(field.id)
                          else next.delete(field.id)
                          return next
                        })
                      }
                    />
                  </div>
                )}
                {fieldError ? (
                  <div id={`${id}-error`} role="alert" className="mt-2 text-sm text-red-700">
                    <p>{fieldError}</p>
                    <Button type="button" variant="ghost" size="sm" onClick={() => revertField(field)} className="mt-1 underline">
                      Вернуть сохранённое значение
                    </Button>
                  </div>
                ) : null}
              </fieldset>
            )
          })}
        </div>
        {!readOnly && onAddField ? (
          <button type="button" className={css.addField} onClick={() => onAddField()}>
            <IconPlus size={16} aria-hidden />
            Добавить поле
          </button>
        ) : null}
      </form>
      <Modal
        open={!!helpField}
        title={helpField?.name ?? ''}
        onClose={() => setHelpField(null)}
        footer={
          <Button type="button" onClick={() => setHelpField(null)}>
            Понятно
          </Button>
        }
      >
        <p className="text-sm leading-6 text-ink-soft">{helpField?.description}</p>
      </Modal>
    </div>
  )
}

function formatCreatedAt(iso?: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function moneyField(field: Field): boolean {
  return field.type === 'number' && (field.options.format === 'currency' || builderV2IsMoneyFieldLabel(field.name))
}

function RecordControl({
  id,
  field,
  value,
  relatedTitles,
  people,
  invalid,
  onChange,
  onBusyChange,
}: {
  id: string
  field: Field
  value: unknown
  relatedTitles: TitleIndex
  people: WorkspacePerson[]
  invalid: boolean
  onChange: (value: unknown) => void
  onBusyChange: (busy: boolean) => void
}) {
  if (field.type === 'attachment' || field.type === 'image') {
    return (
      <FileUpload
        value={Array.isArray(value) ? (value as Attachment[]) : []}
        maxCount={field.options.maxCount}
        onChange={onChange}
        onBusyChange={onBusyChange}
      />
    )
  }
  if (field.type === 'checkbox') {
    return <Checkbox label={value === true ? 'Да' : 'Нет'} checked={value === true} onChecked={onChange} />
  }
  if (field.type === 'member' || (field.type === 'email' && people.length > 0)) {
    const asMember = field.type === 'member'
    const selected = asMember
      ? Array.isArray(value)
        ? String(value[0] ?? '')
        : ''
      : people.find(person => person.email.toLowerCase() === String(value ?? '').toLowerCase())?.id ?? ''
    return (
      <Select
        label={field.name}
        labelHidden
        value={selected}
        placeholder="Не назначен"
        options={[
          { value: '', label: 'Не назначен' },
          ...people.map(person => ({
            value: person.id,
            label: personLabel(person),
            icon: <Avatar id={person.id} size={20} label={personLabel(person)} />,
          })),
        ]}
        onValue={next => {
          if (asMember) onChange(next ? [next] : [])
          else onChange(people.find(person => person.id === next)?.email ?? null)
        }}
      />
    )
  }
  if (field.type === 'long_text') {
    return (
      <textarea
        id={id}
        aria-labelledby={`${id}-label`}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        rows={4}
        className={INPUT}
        value={value == null ? '' : String(value)}
        onChange={event => onChange(event.target.value)}
      />
    )
  }
  if (field.type === 'single_select') {
    const current = typeof value === 'string' ? value : ''
    return (
      <div className={css.chips} role="radiogroup" aria-labelledby={`${id}-label`} id={id}>
        {field.options.choices.map(choice => {
          const checked = choice.id === current
          return (
            <button
              key={choice.id}
              type="button"
              role="radio"
              aria-checked={checked}
              className={css.chipBtn}
              onClick={() => onChange(checked ? null : choice.id)}
            >
              <ChoiceChip name={choice.name} color={choice.color} />
            </button>
          )
        })}
      </div>
    )
  }
  if (field.type === 'multi_select' || field.type === 'relation') {
    const options =
      field.type === 'relation'
        ? (relatedTitles[field.options.tableId] ?? [])
        : field.options.choices.map(choice => ({ id: choice.id, title: choice.name }))
    const selected = Array.isArray(value) ? value.map(String) : []
    const multiple = field.type === 'multi_select' || field.options.allowMultiple !== false
    if (!multiple) {
      return (
        <Select
          label={field.name}
          labelHidden
          value={selected[0] ?? ''}
          placeholder="Не выбрано"
          options={options.map(option => ({ value: option.id, label: option.title }))}
          onValue={next => onChange(next ? [next] : [])}
        />
      )
    }
    return <RecordMultiPicker id={id} name={field.name} options={options} selected={selected} invalid={invalid} onChange={onChange} />
  }
  if (field.type === 'date' || field.type === 'datetime') {
    const instant = dateInstant(value, fieldTimeZone(field))
    const wall = instant === null ? null : instantToWallClock(new Date(instant), fieldTimeZone(field))
    const dateValue = wall?.date ?? ''
    const timeValue = wall?.time ?? '12:00'
    const zone = fieldTimeZone(field)
    const applyDateTime = (date: string, time: string) => {
      if (!date) return onChange(null)
      const next = dateInstant(`${date}T${time}`, zone)
      onChange(next === null ? null : new Date(next).toISOString())
    }
    if (field.type === 'date') {
      return (
        <DateField
          label={field.name}
          labelHidden
          id={id}
          value={dateValue}
          onValue={next => {
            if (!next) return onChange(null)
            const parsed = dateInstant(next, zone)
            onChange(parsed === null ? null : new Date(parsed).toISOString())
          }}
        />
      )
    }
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField label={field.name} labelHidden value={dateValue} onValue={next => applyDateTime(next, timeValue)} />
        <TimeField
          label="Время"
          labelHidden
          value={timeValue}
          onValue={next => {
            if (!dateValue) return
            applyDateTime(dateValue, next)
          }}
        />
      </div>
    )
  }
  if (field.type === 'phone') {
    return (
      <TextField
        label={field.name}
        labelHidden
        id={id}
        type="tel"
        aria-labelledby={`${id}-label`}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        value={value == null ? '' : String(value)}
        onChange={event => onChange(event.target.value === '' ? null : event.target.value)}
        onBlur={event => {
          const next = event.target.value.trim()
          onChange(next ? formatPhone(next) : null)
        }}
      />
    )
  }
  if (field.type === 'number' && moneyField(field)) {
    return <MoneyPanelField id={id} label={field.name} value={value} invalid={invalid} onChange={onChange} />
  }
  return (
    <TextField
      label={field.name}
      labelHidden
      id={id}
      aria-labelledby={`${id}-label`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? `${id}-error` : undefined}
      type={field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : 'text'}
      inputMode={field.type === 'number' ? 'decimal' : undefined}
      value={value == null ? '' : String(value)}
      onChange={event => onChange(event.target.value)}
    />
  )
}

function MoneyPanelField({
  id,
  label,
  value,
  invalid,
  onChange,
}: {
  id: string
  label: string
  value: unknown
  invalid: boolean
  onChange: (value: unknown) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState(() => moneyDraftOf(value))

  useEffect(() => {
    if (document.activeElement === inputRef.current) return
    setText(moneyDraftOf(value))
  }, [value])

  return (
    <div className={css.money}>
      <input
        ref={inputRef as Ref<HTMLInputElement>}
        id={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        value={text}
        onChange={event => {
          const next = builderV2MoneyInputChange(event.target.value, event.target.selectionStart ?? event.target.value.length)
          if (!next) return
          setText(next.text)
          if (!next.text) {
            onChange(null)
            return
          }
          const parsed = builderV2ParseMoneyInput(next.text)
          if (parsed !== null && !Number.isNaN(parsed)) onChange(parsed)
          requestAnimationFrame(() => {
            const el = inputRef.current
            if (el) el.setSelectionRange(next.caret, next.caret)
          })
        }}
        onBlur={() => {
          if (typeof value === 'number' && Number.isFinite(value)) setText(moneyDraftOf(value))
          else if (!text.trim()) {
            setText('')
            onChange(null)
          } else {
            const parsed = builderV2ParseMoneyInput(text)
            if (parsed !== null && !Number.isNaN(parsed)) {
              onChange(parsed)
              setText(moneyDraftOf(parsed))
            }
          }
        }}
      />
      <span aria-hidden className={css.moneySuffix}>
        ₽
      </span>
    </div>
  )
}

function moneyDraftOf(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return ''
  const negative = value < 0
  const [whole = '0', fraction = '00'] = Math.abs(value).toFixed(2).split('.')
  const grouped = builderV2FormatMoneyGrouped(Number(whole)).replace(/^-/, '')
  return `${negative ? '-' : ''}${grouped},${fraction}`
}

function RecordMultiPicker({
  id,
  name,
  options,
  selected,
  invalid,
  onChange,
}: {
  id: string
  name: string
  options: { id: string; title: string }[]
  selected: string[]
  invalid: boolean
  onChange: (value: string[]) => void
}) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const query = search.trim().toLocaleLowerCase('ru-RU')
  const shown = options.filter(option => !query || option.title.toLocaleLowerCase('ru-RU').includes(query))
  const openPicker = () => {
    setSearch('')
    setOpen(true)
  }
  return (
    <div role="group" aria-labelledby={`${id}-label`}>
      <Button
        type="button"
        variant="secondary"
        aria-label={`Выбрать: ${name}`}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-normal"
        onClick={openPicker}
      >
        <span className="flex min-w-0 flex-wrap gap-1.5">
          {selected.length ? (
            selected.map(item => (
              <span key={item} className="max-w-full truncate rounded bg-sand-100 px-2 py-0.5 text-xs">
                {options.find(option => option.id === item)?.title ?? 'Запись недоступна'}
              </span>
            ))
          ) : (
            <span className="text-ink-muted">Не выбрано</span>
          )}
        </span>
        <span className="shrink-0 text-xs text-accent-700">Выбрать</span>
      </Button>
      <Modal
        open={open}
        title={name}
        size="lg"
        onClose={() => setOpen(false)}
        footer={
          <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
            Готово
          </Button>
        }
      >
        <TextField
          label={`Поиск: ${name}`}
          labelHidden
          type="search"
          aria-label={`Поиск: ${name}`}
          placeholder="Найти вариант"
          value={search}
          onChange={event => setSearch(event.target.value)}
          data-autofocus
        />
        <div className="mt-4 max-h-[45dvh] overflow-y-auto">
          {shown.length ? (
            shown.map(option => (
              <div key={option.id} className="px-1 py-1">
                <Checkbox
                  label={option.title}
                  checked={selected.includes(option.id)}
                  onChecked={() =>
                    onChange(selected.includes(option.id) ? selected.filter(item => item !== option.id) : [...selected, option.id])
                  }
                />
              </div>
            ))
          ) : (
            <p className="py-5 text-sm text-ink-muted">{options.length ? 'Ничего не найдено.' : 'Вариантов пока нет.'}</p>
          )}
        </div>
        <p className="mt-3 text-xs text-ink-muted" role="status">
          Выбрано: {selected.length}
        </p>
      </Modal>
    </div>
  )
}
