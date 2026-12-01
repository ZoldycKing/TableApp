'use client'

import type { ImportPreview, SheetInfo } from '@tableapp/import'
import type { Field, FieldType } from '@tableapp/schema'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { tableWorkLink } from '@/lib/table-work-link'
import { Badge, Button, Checkbox, Select, TextField } from '@/components/ui'
import { PrepareApp } from '@/components/prepare-app'
import { FIELD_LABELS, IMPORTABLE_TYPES } from '@/lib/field-labels'
import { formatCell } from '@/lib/format'
import {
  blockerAdvice,
  blockerText,
  columnsWord,
  isImportable,
  noteText,
  rowsWord,
  type PlanIssue,
  type SheetSetup,
} from '@/lib/import-plan'
import css from '@/components/apps-workspace.module.css'

/**
 * Части экрана импорта.
 *
 * Здесь только показ: ни одного серверного действия и ни одного решения.
 * Решения — в `import-screen.tsx` и в `lib/import-plan.ts`.
 */

const number = new Intl.NumberFormat('ru-RU')

export const PREVIEW_LIMIT = 50

function Tag({ tone, children }: { tone: 'plain' | 'warn' | 'bad' | 'good'; children: ReactNode }) {
  const map = { plain: 'neutral', warn: 'wait', bad: 'bad', good: 'ok' } as const
  return <Badge tone={map[tone]}>{children}</Badge>
}

export function SheetPicker({
  sheets,
  selected,
  onToggle,
}: {
  sheets: readonly SheetInfo[]
  selected: readonly string[]
  onToggle: (name: string, next: boolean) => void
}) {
  return (
    <ul className={css.sheetList}>
      {sheets.map((sheet) => {
        const ok = isImportable(sheet)
        const checked = selected.includes(sheet.name)
        return (
          <li key={sheet.name} className={css.sheetRow} data-disabled={ok ? undefined : true}>
            <Checkbox
              checked={checked}
              disabled={!ok}
              label={sheet.name}
              labelHidden
              onChecked={(next) => onToggle(sheet.name, next)}
            />
            <div className={css.sectionCopy}>
              <p className={css.sectionName} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                <span>{sheet.name}</span>
                {sheet.hidden ? <Tag tone="warn">скрытый лист</Tag> : null}
                {ok ? null : <Tag tone="bad">не импортируется</Tag>}
              </p>
              <p className={css.sectionMeta}>
                {number.format(sheet.rows)} {rowsWord(sheet.rows)} · {sheet.columns} {columnsWord(sheet.columns)}
              </p>
              {sheet.header.length > 0 ? (
                <p className={css.sectionMeta} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={sheet.header.join(', ')}>
                  {sheet.header.join(' · ')}
                </p>
              ) : null}
              {sheet.blockers.map((blocker) => (
                <p key={blocker.kind} className={css.alert} style={{ marginTop: 8 }}>
                  {blockerText(blocker)}
                  {blockerAdvice(blocker) ? ` ${blockerAdvice(blocker)}` : ''}
                </p>
              ))}
              {sheet.notes.map((note) => (
                <p key={note.kind} className={css.warn} style={{ marginTop: 8 }}>
                  {noteText(note)}
                </p>
              ))}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function SheetTabs({
  setups,
  active,
  onSelect,
}: {
  setups: readonly SheetSetup[]
  active: string
  onSelect: (name: string) => void
}) {
  if (setups.length < 2) return null
  return (
    <div className={css.tabRow}>
      {setups.map((setup) => {
        const done = setup.outcome?.status === 'done' || setup.outcome?.status === 'repeat'
        const failed = setup.outcome?.status === 'failed'
        return (
          <button
            key={setup.name}
            type="button"
            onClick={() => onSelect(setup.name)}
            aria-current={setup.name === active ? 'true' : undefined}
            className={css.sheetTab}
          >
            {setup.name}
            {done ? <span aria-hidden>✓</span> : null}
            {failed ? <span aria-hidden>!</span> : null}
          </button>
        )
      })}
    </div>
  )
}

export function Destination({
  setup,
  preview,
  tables,
  busy,
  onName,
  onTable,
}: {
  setup: SheetSetup
  preview: ImportPreview
  tables: readonly { id: string; name: string }[]
  busy: boolean
  onName: (name: string) => void
  onTable: (tableId: string | null) => void
}) {
  const mapped = Object.keys(setup.mapping).length
  return (
    <div className={tables.length ? `${css.panelBox} ${css.panelSplit}` : css.panelBox}>
      {tables.length ? (
        <Select
          label="Куда"
          value={setup.destination.kind === 'new' ? 'new' : setup.destination.tableId}
          disabled={busy}
          onValue={(value) => onTable(value === 'new' ? null : value)}
          options={[
            { value: 'new', label: 'Создать новую таблицу' },
            ...tables.map(table => ({ value: table.id, label: `Добавить в «${table.name}»` })),
          ]}
        />
      ) : null}

      {setup.destination.kind === 'new' ? (
        <TextField
          label="Название таблицы"
          value={setup.destination.name}
          disabled={busy}
          onChange={(event) => onName(event.target.value)}
        />
      ) : (
        <p className={css.hint} style={{ alignSelf: 'end' }}>
          Колонок сопоставлено: {mapped} из {preview.fields.length}. Выберите соответствие в шапке
          таблицы ниже; остальные колонки не перенесутся.
        </p>
      )}
    </div>
  )
}

export function PreviewTable({
  preview,
  setup,
  targetFields,
  busy,
  onName,
  onType,
  onMap,
  editing = false,
}: {
  preview: ImportPreview
  setup: SheetSetup
  targetFields: readonly Field[]
  busy: boolean
  onName: (index: number, value: string) => void
  onType: (index: number, value: FieldType) => void
  onMap: (column: number, targetId: string) => void
  editing?: boolean
}) {
  const append = setup.destination.kind === 'existing'
  return (
    <div className={css.previewScroll}>
      <table aria-label="Предпросмотр данных" className={css.previewTable}>
        <thead>
          <tr>
            {preview.fields.map((field, index) => (
              <th key={field.id}>
                {append ? (
                  <div className={css.stack} style={{ gap: 6 }}>
                    <p className={css.sectionName} title={field.name}>{field.name}</p>
                    <Select
                      label={`Колонка Scatta для «${field.name}»`}
                      labelHidden
                      value={setup.mapping[index] ?? ''}
                      disabled={busy}
                      placeholder="не переносить"
                      onValue={(value) => onMap(index, value)}
                      options={[
                        { value: '', label: 'не переносить' },
                        ...targetFields.map(candidate => ({ value: candidate.id, label: candidate.name })),
                      ]}
                    />
                  </div>
                ) : editing ? (
                  <div className={css.stack} style={{ gap: 6 }}>
                    <TextField
                      label={`Название колонки ${index + 1}`}
                      labelHidden
                      value={setup.nameOverrides[index] ?? field.name}
                      disabled={busy}
                      onChange={(event) => onName(index, event.target.value)}
                    />
                    <Select
                      label={`Тип колонки «${field.name}»`}
                      labelHidden
                      value={field.type}
                      disabled={busy}
                      onValue={(value) => onType(index, value as FieldType)}
                      options={IMPORTABLE_TYPES.map(type => ({ value: type, label: FIELD_LABELS[type] }))}
                    />
                  </div>
                ) : <span>{field.name}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {preview.rows.slice(0, PREVIEW_LIMIT).map((row, rowIndex) => (
            <tr key={rowIndex}>
              {preview.fields.map((field) => {
                const text = formatCell(field, row[field.id])
                return (
                  <td key={field.id} title={text}>
                    {text || <span style={{ color: 'var(--sc-text-3)' }}>—</span>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Summary({
  lines,
  issues,
}: {
  lines: readonly string[]
  issues: readonly PlanIssue[]
}) {
  return (
    <div className={css.panelBox}>
      <h2 className={css.groupLabel}>Что произойдёт</h2>
      <ul className={css.list} style={{ margin: 0 }}>
        {lines.map((line) => (
          <li key={line} className={css.hint}>{line}</li>
        ))}
      </ul>
      {issues.length > 0 ? (
        <ul className={css.list} style={{ margin: 0 }}>
          {issues.map((issue) => (
            <li key={issue.text} className={issue.level === 'block' ? css.alert : css.warn}>
              {issue.text}
            </li>
          ))}
        </ul>
      ) : null}
      <p className={css.hint}>
        Переносятся значения ячеек. Формулы Excel и связи нужно будет настроить в Scatta.
      </p>
    </div>
  )
}

export function Results({
  setups,
  onRetry,
  onMore,
  busy,
  more,
  returnAppId,
  automaticApp = false,
  appHref,
}: {
  setups: readonly SheetSetup[]
  onRetry: () => void
  onMore: () => void
  busy: boolean
  more: number
  returnAppId?: string
  automaticApp?: boolean
  appHref?: string
}) {
  const failed = setups.filter((setup) => setup.outcome?.status === 'failed')
  const [preparing, setPreparing] = useState(false)
  const ready = [...new Map(setups.flatMap(setup => setup.outcome?.tableId && ['done', 'repeat'].includes(setup.outcome.status)
    ? [[setup.outcome.tableId, { id: setup.outcome.tableId, name: setup.destination.kind === 'new' ? setup.destination.name : setup.name }] as const] : [])).values()]

  return (
    <section>
      <h2 className={css.groupLabel} style={{ fontSize: 16 }}>
        {failed.length ? 'Проверьте результат загрузки' : 'Данные в Scatta'}
      </h2>

      <ul className={css.resultList}>
        {setups.map((setup) => {
          const outcome = setup.outcome
          const ok = outcome?.status === 'done' || outcome?.status === 'repeat'
          return (
            <li
              key={setup.name}
              className={css.resultRow}
              data-ok={ok || undefined}
              data-bad={outcome?.status === 'failed' || undefined}
            >
              <span className={css.sectionCopy}>
                <strong>{setup.name}</strong>
                <span className={css.sectionMeta}> — {outcome ? outcome.text : 'ещё не импортирован'}</span>
              </span>
              {ok && outcome?.tableId ? (
                <Button
                  href={tableWorkLink(outcome.tableId, true)}
                  variant="secondary"
                  size="sm"
                  aria-label={`Открыть таблицу «${setup.destination.kind === 'new' ? setup.destination.name : setup.name}»`}
                >
                  Открыть таблицу
                </Button>
              ) : null}
            </li>
          )
        })}
      </ul>

      {ready.length ? (
        <fieldset disabled={busy} className={css.stack} style={{ border: 0, margin: '20px 0 0', padding: 0, minWidth: 0 }}>
          {automaticApp
            ? appHref ? <Button href={appHref}>Открыть приложение</Button> : null
            : returnAppId
              ? (
                <div className={css.panelBox}>
                  <h3 className={css.groupLabel} style={{ fontSize: 16 }}>Продолжите настройку приложения</h3>
                  <p className={css.hint}>Данные загружены. Вернитесь к настройке и проверьте разделы приложения.</p>
                  <div>
                    <Button href={`/setup?app=${encodeURIComponent(returnAppId)}&step=data`}>
                      Вернуться к настройке приложения
                    </Button>
                  </div>
                </div>
              )
              : <PrepareApp tables={ready} onPendingChange={setPreparing} />}
        </fieldset>
      ) : null}

      <div className={css.submitRow} style={{ marginTop: 14 }}>
        {failed.length > 0 ? (
          <Button type="button" variant="secondary" onClick={onRetry} disabled={busy || preparing} loading={busy}>
            {`Повторить загрузку: ${failed.length}`}
          </Button>
        ) : null}
        {more > 0 ? (
          <Button type="button" variant="secondary" onClick={onMore} disabled={busy || preparing}>
            {`Загрузить остальные листы: ${more}`}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
