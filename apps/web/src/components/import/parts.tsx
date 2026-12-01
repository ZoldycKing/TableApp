'use client'

import type {
  ErrorPolicy,
  FileIssue,
  ImportFixes,
  ImportPreview,
  SheetInfo,
  StructureFixes,
  StructureIssue,
  TypeCandidate,
  ValueFixes,
  ValueIssue,
} from '@tableapp/import'
import {
  cellKey,
  defaultStructureFixes,
  fileIssueAction,
  fileIssueText,
  formulaFixStatus,
  normalizeAddress,
  structureIssueAction,
  structureIssueText,
  typeCandidateAction,
  typeCandidateDoneText,
  typeCandidateKey,
  typeCandidateText,
  valueIssueAction,
  valueIssueDoneText,
  valueIssueKey,
  valueIssueText,
} from '@tableapp/import'
import type { Field, FieldType } from '@tableapp/schema'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { tableWorkLink } from '@/lib/table-work-link'
import { Badge, Button, Checkbox, Select, Switch, TextField } from '@/components/ui'
import { ShellIcon } from '@/components/shell/icons'
import { PrepareApp } from '@/components/prepare-app'
import { FIELD_LABELS, IMPORTABLE_TYPES } from '@/lib/field-labels'
import { formatCell } from '@/lib/format'
import {
  blockerAdvice,
  blockerText,
  columnsWord,
  emptySheetsPhrase,
  emptyFixes,
  ERROR_POLICY_OPTIONS,
  errorsDoneText,
  formulasDoneText,
  isImportable,
  noteText,
  problemsWord,
  rowsWord,
  sheetProblems,
  sheetsLocative,
  sheetsWord,
  type PlanIssue,
  type SheetSetup,
} from '@/lib/import-plan'
import css from '@/components/apps-workspace.module.css'

export type SheetRepairUi = {
  fixes: ImportFixes
  manualFormulas: boolean
  computeNote: string | null
  /** Ошибки вычисления считаются решёнными, только когда человек выбрал политику. */
  errorChosen?: boolean
  /** Раскрыт ли блок ошибок после выбора политики (для «Изменить» / «Готово»). */
  errorsOpen?: boolean
  structureFixes?: StructureFixes
}

/** Мягкие проблемы файла: жёлтый блок, импорт не останавливают. */
const SOFT_FILE_KINDS = new Set<FileIssue['kind']>([
  'macros',
  'pivots',
  'images',
  'encoding',
  'delimiter',
])

export function isSoftFileIssue(issue: FileIssue): boolean {
  return SOFT_FILE_KINDS.has(issue.kind)
}

function structureDoneText(issue: StructureIssue, fixes: StructureFixes): string {
  switch (issue.kind) {
    case 'header_pick':
      return `Заголовки взяты из строки ${(fixes.headerRow ?? issue.suggested) + 1}.`
    case 'multiline_header':
      return 'Заголовки объединены в одну строку.'
    case 'empty_headers':
      return 'Пустые заголовки заполнены.'
    case 'duplicate_headers':
      return 'Названия колонок сделаны уникальными.'
    case 'merged_cells':
      return 'Значения объединённых ячеек повторены.'
    case 'empty_rows':
      return 'Пустые строки пропущены.'
    case 'empty_columns':
      return 'Пустые колонки убраны.'
    case 'total_rows':
      return 'Строки итогов пропущены.'
    case 'multi_table':
      return 'Взята первая таблица.'
    case 'hidden_rows':
      return 'Скрытые строки пропущены.'
    case 'hidden_columns':
      return 'Скрытые колонки убраны.'
  }
}

/** «Ещё 6 проблем» / «Ещё 1 проблема» — для свёртки длинного списка. */
export function moreProblemsLabel(count: number): string {
  return `Ещё ${count} ${problemsWord(count)}`
}

/**
 * Если открытых блоков больше 4 — показываем первые 3 и кнопку «Ещё N».
 * Primary в сводке один («Исправить автоматически»); здесь только secondary.
 */
function CollapsibleProblems({ items }: { items: ReactNode[] }) {
  const [expanded, setExpanded] = useState(false)
  const collapse = items.length > 4
  const visible = collapse && !expanded ? items.slice(0, 3) : items
  const hidden = collapse && !expanded ? items.length - 3 : 0
  return (
    <div className={css.problemList}>
      {visible}
      {hidden > 0 ? (
        <button type="button" className={css.problemsMore} onClick={() => setExpanded(true)}>
          {moreProblemsLabel(hidden)}
        </button>
      ) : null}
      {collapse && expanded ? (
        <button type="button" className={css.problemsMore} onClick={() => setExpanded(false)}>
          Свернуть
        </button>
      ) : null}
    </div>
  )
}

/** Жёлтые блоки про сам файл (макросы, сводные, кодировка…) над сводкой по листам. */
export function FileIssuesBar({
  issues,
  dismissed,
  busy,
  onDismiss,
}: {
  issues: readonly FileIssue[]
  dismissed: ReadonlySet<string>
  busy: boolean
  onDismiss: (kind: string) => void
}) {
  const soft = issues.filter((issue) => isSoftFileIssue(issue) && !dismissed.has(issue.kind))
  if (soft.length === 0) return null
  const blocks = soft.map((issue) => {
    const action = fileIssueAction(issue)
    return (
      <div key={issue.kind} className={css.problemBlock}>
        <span className={css.problemIcon} aria-hidden>
          <ShellIcon name="warning" className="size-[16px]" />
        </span>
        <div className={css.sheetFix}>
          <div className={css.sheetFixHead}>
            <p className={css.problemText}>{fileIssueText(issue)}</p>
            {action ? (
              <div className={css.formActions}>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => onDismiss(issue.kind)}
                >
                  {action}
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    )
  })
  return (
    <div className={css.stack} style={{ gap: 8 }}>
      <CollapsibleProblems items={blocks} />
    </div>
  )
}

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

export function sheetAnchorId(index: number): string {
  return `sheet-card-${index}`
}

export function SheetPicker({
  sheets,
  selected,
  repairs,
  fileIssues,
  dismissedFileIssues,
  busy,
  onToggle,
  onCompute,
  onToggleManual,
  onFormulaValue,
  onErrorPolicy,
  onErrorsOpen,
  onErrorValue,
  onAutofix,
  onDismissFileIssue,
  onStructureFix,
  onStructureUndo,
}: {
  sheets: readonly SheetInfo[]
  selected: readonly string[]
  repairs: Record<string, SheetRepairUi>
  fileIssues: readonly FileIssue[]
  dismissedFileIssues: ReadonlySet<string>
  busy: boolean
  onToggle: (name: string, next: boolean) => void
  onCompute: (name: string) => void
  onToggleManual: (name: string, open: boolean) => void
  onFormulaValue: (name: string, address: string, value: string) => void
  onErrorPolicy: (name: string, policy: ErrorPolicy) => void
  onErrorsOpen: (name: string, open: boolean) => void
  onErrorValue: (name: string, address: string, value: string) => void
  onAutofix: () => void
  onDismissFileIssue: (kind: string) => void
  onStructureFix: (name: string, issue: StructureIssue) => void
  onStructureUndo?: (name: string, kind: StructureIssue['kind']) => void
}) {
  const usable = sheets.filter((sheet) => !sheet.blockers.some((blocker) => blocker.kind === 'empty'))
  const skipped = sheets.filter((sheet) => sheet.blockers.some((blocker) => blocker.kind === 'empty'))
  const [skippedOpen, setSkippedOpen] = useState(false)

  const problemsOf = (sheet: SheetInfo) => {
    const repair = repairs[sheet.name]
    return sheetProblems(
      sheet,
      repair?.fixes ?? emptyFixes(),
      repair?.errorChosen ?? false,
      repair?.structureFixes ?? defaultStructureFixes(),
    )
  }
  const softFileOpen = fileIssues.filter(
    (issue) => isSoftFileIssue(issue) && !dismissedFileIssues.has(issue.kind),
  ).length
  const problemSheets = usable.filter((sheet) => problemsOf(sheet).open > 0)
  const openTotal = problemSheets.reduce((sum, sheet) => sum + problemsOf(sheet).open, 0) + softFileOpen
  const anyProblems = usable.some((sheet) => problemsOf(sheet).total > 0) || softFileOpen > 0

  const showFirstOpen = () => {
    const first = problemSheets[0]
    if (!first) return
    const index = sheets.indexOf(first)
    document.getElementById(sheetAnchorId(index))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  return (
    <div className={css.stack}>
      <FileIssuesBar
        issues={fileIssues}
        dismissed={dismissedFileIssues}
        busy={busy}
        onDismiss={onDismissFileIssue}
      />

      {anyProblems ? (
        <div className={css.problemBar} data-open={openTotal > 0 || undefined}>
          <p className={css.problemBarText}>
            {openTotal > 0
              ? problemSheets.length > 0
                ? `Найдено ${openTotal} ${problemsWord(openTotal)} в ${problemSheets.length} ${sheetsLocative(problemSheets.length)}`
                : `Найдено ${openTotal} ${problemsWord(openTotal)}`
              : 'Все проблемы исправлены'}
          </p>
          {openTotal > 0 ? (
            <div className={css.formActions}>
              <Button type="button" size="sm" variant="primary" disabled={busy} onClick={onAutofix}>
                Исправить автоматически
              </Button>
              {problemSheets.length > 0 ? (
                <Button type="button" size="sm" variant="secondary" onClick={showFirstOpen}>
                  Показать
                </Button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}

      <ul className={css.sheetList}>
        {usable.map((sheet) => {
          const index = sheets.indexOf(sheet)
          const ok = isImportable(sheet)
          const checked = selected.includes(sheet.name)
          const hardBlockers = sheet.blockers.filter((blocker) => blocker.kind !== 'empty')
          const repair = repairs[sheet.name]
          const formulaNote = sheet.notes.find((note) => note.kind === 'formulas')
          const errorNote = sheet.notes.find((note) => note.kind === 'errors')
          const headerNote = sheet.notes.find((note) => note.kind === 'header_only')
          const formulaStatus = formulaFixStatus(sheet.pendingFormulas, repair?.fixes.formulaValues ?? {})
          const problems = problemsOf(sheet)
          const state = problems.total === 0 ? undefined : problems.open > 0 ? 'open' : 'done'

          return (
            <li
              key={sheet.name}
              id={sheetAnchorId(index)}
              className={css.sheetRow}
              data-disabled={ok ? undefined : true}
              data-problem={state}
            >
              <Checkbox
                checked={checked}
                disabled={!ok}
                label={sheet.name}
                labelHidden
                onChecked={(next) => onToggle(sheet.name, next)}
              />
              <div className={css.sectionCopy}>
                <p className={css.sectionName} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <span className={css.sheetTitle}>
                    <ShellIcon name="table" className={css.sheetTitleIcon} />
                    <span>{sheet.name}</span>
                  </span>
                  {sheet.hidden ? <Tag tone="plain">скрытый лист</Tag> : null}
                  {ok ? null : <Tag tone="bad">не импортируется</Tag>}
                  {state === 'open' ? <Tag tone="warn">{`${problems.open} ${problemsWord(problems.open)}`}</Tag> : null}
                  {state === 'done' ? <Tag tone="good">Исправлено</Tag> : null}
                  {ok && !state ? <Tag tone="good">Без проблем</Tag> : null}
                </p>
                <p className={css.sectionMeta}>
                  {number.format(sheet.rows)} {rowsWord(sheet.rows)} · {sheet.columns} {columnsWord(sheet.columns)}
                </p>
                {sheet.header.length > 0 ? (
                  <p className={css.sectionMeta} style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={sheet.header.join(', ')}>
                    {sheet.header.join(' · ')}
                  </p>
                ) : null}

                {headerNote ? (
                  <p className={css.hint} style={{ marginTop: 8 }}>{noteText(headerNote)}</p>
                ) : null}

                {hardBlockers.map((blocker) => (
                  <p
                    key={blocker.kind}
                    className={blocker.kind === 'unreadable' ? css.alert : css.warn}
                    style={{ marginTop: 8 }}
                  >
                    {blockerText(blocker)}
                    {blockerAdvice(blocker) ? ` ${blockerAdvice(blocker)}` : ''}
                  </p>
                ))}

                {(() => {
                  const openBlocks: ReactNode[] = []
                  const doneBlocks: ReactNode[] = []

                  if (formulaNote) {
                    const done = formulaStatus.total > 0 && formulaStatus.fixed === formulaStatus.total
                    const node = (
                      <div key="formulas" className={css.problemBlock} data-done={done || undefined}>
                        <span className={css.problemIcon} aria-hidden>
                          <ShellIcon name={done ? 'check' : 'warning'} className="size-[16px]" />
                        </span>
                        <div className={css.sheetFix}>
                          {done ? (
                            <div className={css.sheetFixHead}>
                              <p className={css.problemText}>{formulasDoneText(sheet.pendingFormulas.map((cell) => cell.address))}</p>
                              <div className={css.formActions}>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy || !ok}
                                  aria-expanded={repair?.manualFormulas || undefined}
                                  onClick={() => onToggleManual(sheet.name, !repair?.manualFormulas)}
                                >
                                  {repair?.manualFormulas ? 'Свернуть' : 'Изменить'}
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className={css.sheetFixHead}>
                                <p className={css.problemText}>{noteText(formulaNote)}</p>
                                <div className={css.formActions}>
                                  <Button type="button" size="sm" variant="secondary" disabled={busy || !ok} onClick={() => onCompute(sheet.name)}>
                                    Посчитать
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy || !ok}
                                    aria-expanded={repair?.manualFormulas || undefined}
                                    onClick={() => onToggleManual(sheet.name, !repair?.manualFormulas)}
                                  >
                                    Ввести вручную
                                  </Button>
                                </div>
                              </div>
                              {repair?.computeNote ? <p className={css.hint}>{repair.computeNote}</p> : null}
                              <p className={css.sectionMeta}>
                                Исправлено {formulaStatus.fixed} из {formulaStatus.total}.
                              </p>
                            </>
                          )}
                          {repair?.manualFormulas ? (
                            <ul className={css.formList}>
                              {sheet.pendingFormulas.map((cell) => (
                                <li key={cell.address} className={css.formCell}>
                                  <div className={css.formCellHead}>
                                    <span className={css.sectionName}>{cell.address}</span>
                                    <span className={css.formFormula}>{cell.formula ? `=${cell.formula.replace(/^=/, '')}` : ''}</span>
                                  </div>
                                  <TextField
                                    label={`Значение для ${cell.address}`}
                                    labelHidden
                                    placeholder={`Значение для ${cell.address}`}
                                    value={
                                      repair.fixes.formulaValues[normalizeAddress(cell.address)]
                                      ?? repair.fixes.formulaValues[cell.address]
                                      ?? ''
                                    }
                                    disabled={busy}
                                    onChange={(event) => onFormulaValue(sheet.name, cell.address, event.target.value)}
                                  />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </div>
                    )
                    ;(done ? doneBlocks : openBlocks).push(node)
                  }

                  if (errorNote) {
                    const done = Boolean(repair?.errorChosen) && !repair?.errorsOpen
                    const node = (
                      <div key="errors" className={css.problemBlock} data-done={repair?.errorChosen || undefined}>
                        <span className={css.problemIcon} aria-hidden>
                          <ShellIcon name={repair?.errorChosen ? 'check' : 'warning'} className="size-[16px]" />
                        </span>
                        <div className={css.sheetFix}>
                          {done ? (
                            <div className={css.sheetFixHead}>
                              <p className={css.problemText}>
                                {errorsDoneText(repair!.fixes.errorPolicy, sheet.errorCells.map((cell) => cell.address))}
                              </p>
                              <div className={css.formActions}>
                                <Button type="button" size="sm" variant="ghost" disabled={busy || !ok} onClick={() => onErrorsOpen(sheet.name, true)}>
                                  Изменить
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className={css.sheetFixHead}>
                              <p className={css.problemText}>{noteText(errorNote)}</p>
                              <div className={css.formActions} role="group" aria-label={`Ошибки вычисления на листе «${sheet.name}»`}>
                                {ERROR_POLICY_OPTIONS.map((option) => {
                                  const chosen = repair?.errorChosen && repair.fixes.errorPolicy === option.value
                                  return (
                                    <Button
                                      key={option.value}
                                      type="button"
                                      size="sm"
                                      variant="secondary"
                                      aria-pressed={chosen || undefined}
                                      disabled={busy || !ok}
                                      onClick={() => onErrorPolicy(sheet.name, option.value)}
                                    >
                                      {option.label}{option.value === 'blank' ? ' (рекомендуем)' : ''}
                                    </Button>
                                  )
                                })}
                                {repair?.errorChosen ? (
                                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => onErrorsOpen(sheet.name, false)}>
                                    Готово
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          )}
                          {repair?.errorChosen && repair.errorsOpen && repair.fixes.errorPolicy === 'manual' ? (
                            <ul className={css.formList}>
                              {sheet.errorCells.map((cell) => (
                                <li key={cell.address} className={css.formCell}>
                                  <div className={css.formCellHead}>
                                    <span className={css.sectionName}>{cell.address}</span>
                                    <span className={css.formFormula}>{cell.error}</span>
                                  </div>
                                  <TextField
                                    label={`Значение для ${cell.address}`}
                                    labelHidden
                                    placeholder={`Значение для ${cell.address}`}
                                    value={
                                      repair.fixes.errorValues[normalizeAddress(cell.address)]
                                      ?? repair.fixes.errorValues[cell.address]
                                      ?? ''
                                    }
                                    disabled={busy}
                                    onChange={(event) => onErrorValue(sheet.name, cell.address, event.target.value)}
                                  />
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      </div>
                    )
                    ;(done ? doneBlocks : openBlocks).push(node)
                  }

                  for (const issue of sheet.structure ?? []) {
                    const structureFixes = repair?.structureFixes ?? defaultStructureFixes()
                    const done = Boolean(structureFixes.resolved?.[issue.kind])
                    const node = (
                      <div key={issue.kind} className={css.problemBlock} data-done={done || undefined}>
                        <span className={css.problemIcon} aria-hidden>
                          <ShellIcon name={done ? 'check' : 'warning'} className="size-[16px]" />
                        </span>
                        <div className={css.sheetFix}>
                          <div className={css.sheetFixHead}>
                            {done ? (
                              <>
                                <p className={css.problemText}>{structureDoneText(issue, structureFixes)}</p>
                                <div className={css.formActions}>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    disabled={busy || !ok || !onStructureUndo}
                                    onClick={() => onStructureUndo?.(sheet.name, issue.kind)}
                                  >
                                    Изменить
                                  </Button>
                                </div>
                              </>
                            ) : (
                              <>
                                <p className={css.problemText}>{structureIssueText(issue)}</p>
                                <div className={css.formActions}>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    disabled={busy || !ok}
                                    onClick={() => onStructureFix(sheet.name, issue)}
                                  >
                                    {structureIssueAction(issue)}
                                  </Button>
                                  {issue.kind === 'header_pick'
                                    ? issue.candidates
                                        .filter((row) => row !== issue.suggested)
                                        .map((row) => (
                                          <Button
                                            key={row}
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            disabled={busy || !ok}
                                            onClick={() => onStructureFix(sheet.name, { ...issue, suggested: row })}
                                          >
                                            Строка {row + 1}
                                          </Button>
                                        ))
                                    : null}
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                    ;(done ? doneBlocks : openBlocks).push(node)
                  }

                  return (
                    <>
                      <CollapsibleProblems items={openBlocks} />
                      {doneBlocks}
                    </>
                  )
                })()}
              </div>
            </li>
          )
        })}
      </ul>

      {skipped.length > 0 ? (
        <div className={css.skippedBox}>
          <button
            type="button"
            className={css.skippedToggle}
            aria-expanded={skippedOpen}
            onClick={() => setSkippedOpen((value) => !value)}
          >
            <span>Пропущено: {emptySheetsPhrase(skipped.length)}</span>
            <span aria-hidden>{skippedOpen ? '▾' : '▸'}</span>
          </button>
          {skippedOpen ? (
            <ul className={css.skippedList}>
              {skipped.map((sheet) => (
                <li key={sheet.name}>{sheet.name}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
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

export type ProblemFocus = { row?: number; col: number; nonce: number }

function uniqueIssues(items: readonly ValueIssue[]): ValueIssue[] {
  const seen = new Set<string>()
  const out: ValueIssue[] = []
  for (const issue of items) {
    const key = valueIssueKey(issue)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(issue)
  }
  return out
}

function valueFocus(issue: ValueIssue): { row?: number; col: number } {
  if (issue.kind === 'duplicate_rows') return { row: issue.rows[0], col: 0 }
  const column = 'column' in issue ? issue.column : 0
  const first = issue.cells[0]
  return first ? { row: first.row, col: first.col } : { col: column }
}

function ProblemBlock({
  done,
  text,
  links,
  children,
}: {
  done: boolean
  text: string
  /** Текстовые ссылки под описанием (на 390 — под основной кнопкой). */
  links?: ReactNode
  children?: ReactNode
}) {
  // Блоки типов: main | actions как дети списка с subgrid — одна ширина кнопок.
  if (links) {
    return (
      <div className={css.problemBlock} data-type data-done={done || undefined}>
        <div className={css.problemMain}>
          <span className={css.problemIcon} aria-hidden>
            <ShellIcon name={done ? 'check' : 'warning'} className="size-[16px]" />
          </span>
          <p className={css.problemText}>{text}</p>
        </div>
        {children ? <div className={css.formActions}>{children}</div> : null}
        {links}
      </div>
    )
  }
  return (
    <div className={css.problemBlock} data-done={done || undefined}>
      <span className={css.problemIcon} aria-hidden>
        <ShellIcon name={done ? 'check' : 'warning'} className="size-[16px]" />
      </span>
      <div className={css.sheetFix}>
        <div className={css.sheetFixHead}>
          <p className={css.problemText}>{text}</p>
          {children ? <div className={css.formActions}>{children}</div> : null}
        </div>
      </div>
    </div>
  )
}

/** Решённая проблема: одна компактная строка внизу списка. */
function ProblemDoneRow({
  text,
  canUndo,
  busy,
  onUndo,
}: {
  text: string
  canUndo: boolean
  busy: boolean
  onUndo: () => void
}) {
  return (
    <div className={css.problemDoneRow}>
      <span className={css.problemDoneMark} aria-hidden>✓</span>
      <p className={css.problemDoneText}>
        <span>{text.replace(/\.$/, '')}</span>
        <span className={css.problemLinkSep} aria-hidden>·</span>
        <span>исправлено</span>
        {canUndo ? (
          <>
            <span className={css.problemLinkSep} aria-hidden>·</span>
            <button type="button" className={css.problemLink} disabled={busy} onClick={onUndo}>
              Изменить
            </button>
          </>
        ) : null}
      </p>
    </div>
  )
}

function ProblemTextLinks({
  items,
}: {
  items: { label: string; disabled?: boolean; onClick: () => void }[]
}) {
  return (
    <div className={css.problemLinks}>
      {items.map((item, index) => (
        <span key={item.label} className={css.problemLinkItem}>
          {index > 0 ? <span className={css.problemLinkSep} aria-hidden>·</span> : null}
          <button type="button" className={css.problemLink} disabled={item.disabled} onClick={item.onClick}>
            {item.label}
          </button>
        </span>
      ))}
    </div>
  )
}

function pendingTypesNote(count: number): string {
  if (count <= 0) return ''
  const verb = count === 1 ? 'требует' : 'требуют'
  return ` · ещё ${count} ${verb} вашего решения`
}

/**
 * Единая панель проблем на шаге «Проверка»: значения (каталог C) и предложения
 * типа колонок (каталог D). Счётчик решённых и оставшихся, переход к ячейке или
 * колонке, фильтр строк. Отмена последнего действия — в тосте и в блоке «Изменить».
 */
export function ValueProblemPanel({
  issues,
  candidates,
  fixes,
  busy,
  undoKeys,
  onFix,
  onAutofix,
  onAccept,
  onDismiss,
  onUndoLast,
  onJump,
  onlyProblems,
  onOnlyProblemsChange,
  problemRowCount,
}: {
  issues: readonly ValueIssue[]
  candidates: readonly TypeCandidate[]
  fixes: ValueFixes
  busy: boolean
  /** Ключи блоков, у которых сейчас доступна отмена (последнее действие). */
  undoKeys: ReadonlySet<string>
  onFix: (issue: ValueIssue) => void
  onAutofix: () => void
  onAccept: (candidate: TypeCandidate) => void
  onDismiss: (candidate: TypeCandidate) => void
  onUndoLast: () => void
  onJump: (target: { row?: number; col: number }) => void
  onlyProblems: boolean
  onOnlyProblemsChange: (value: boolean) => void
  problemRowCount: number
}) {
  const resolved = fixes.resolved ?? {}
  const decisions = fixes.typeDecisions ?? {}

  const liveOpen = issues.filter((issue) => !resolved[valueIssueKey(issue)])
  const openKeys = new Set(liveOpen.map((issue) => valueIssueKey(issue)))
  const doneValues = uniqueIssues([
    ...issues.filter((issue) => resolved[valueIssueKey(issue)]),
    ...(fixes.closed ?? []).filter((issue) => resolved[valueIssueKey(issue)] && !openKeys.has(valueIssueKey(issue))),
  ])
  const openTypes = candidates.filter((candidate) => !decisions[typeCandidateKey(candidate.column)])
  const doneTypes = Object.values(decisions)

  const open = liveOpen.length + openTypes.length
  const done = doneValues.length + doneTypes.length
  const total = open + done
  if (total === 0) return null
  const percent = Math.round((done / total) * 100)

  const valueOpenBlock = (issue: ValueIssue) => (
    <ProblemBlock key={`v:${valueIssueKey(issue)}`} done={false} text={valueIssueText(issue)}>
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onFix(issue)}>
        {valueIssueAction(issue)}
      </Button>
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onJump(valueFocus(issue))}>
        Показать в таблице
      </Button>
    </ProblemBlock>
  )

  const typeFocus = (candidate: TypeCandidate) => ({
    row: candidate.outliers[0]?.row,
    col: candidate.column,
  })

  const typeOpenBlock = (candidate: TypeCandidate) => (
    <ProblemBlock
      key={`t:${candidate.column}`}
      done={false}
      text={typeCandidateText(candidate)}
      links={(
        <ProblemTextLinks
          items={[
            { label: 'Оставить текстом', disabled: busy, onClick: () => onDismiss(candidate) },
            { label: 'Показать в таблице', disabled: busy, onClick: () => onJump(typeFocus(candidate)) },
          ]}
        />
      )}
    >
      <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => onAccept(candidate)}>
        {typeCandidateAction(candidate)}
      </Button>
    </ProblemBlock>
  )

  const openBlocks = [
    ...openTypes.map((candidate) => typeOpenBlock(candidate)),
    ...liveOpen.map((issue) => valueOpenBlock(issue)),
  ]

  const filterLabel = `Только строки с проблемами${problemRowCount > 0 ? ` · ${problemRowCount}` : ''}`
  const doneRows = [
    ...doneValues.map((issue) => {
      const key = valueIssueKey(issue)
      return (
        <ProblemDoneRow
          key={`v:${key}`}
          text={valueIssueDoneText(issue)}
          canUndo={undoKeys.has(key)}
          busy={busy}
          onUndo={onUndoLast}
        />
      )
    }),
    ...doneTypes.map(({ decision, candidate }) => {
      const key = typeCandidateKey(candidate.column)
      return (
        <ProblemDoneRow
          key={`t:${candidate.column}`}
          text={typeCandidateDoneText(candidate, decision)}
          canUndo={undoKeys.has(key)}
          busy={busy}
          onUndo={onUndoLast}
        />
      )
    }),
  ]

  return (
    <div className={css.stack} style={{ gap: 8 }}>
      <div className={css.problemPanel} data-open={open > 0 || undefined}>
        <div className={css.problemSummary}>
          <p className={css.problemBarText}>
            {open > 0
              ? `Осталось ${open} ${problemsWord(open)}${pendingTypesNote(openTypes.length)}`
              : 'Все проблемы решены'}
          </p>
          <p className={css.problemCounter}>Решено {done} из {total}</p>
        </div>
        <div className={css.problemMeter} aria-hidden>
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className={css.problemTools}>
          {liveOpen.length > 0 ? (
            <Button type="button" size="sm" variant="primary" disabled={busy} onClick={onAutofix}>
              Исправить автоматически
            </Button>
          ) : null}
          <div className={css.problemFilter}>
            <Switch
              checked={onlyProblems}
              onChecked={onOnlyProblemsChange}
              disabled={problemRowCount === 0 && !onlyProblems}
              label={filterLabel}
            />
          </div>
        </div>
      </div>
      <CollapsibleProblems items={openBlocks} />
      {doneRows.length > 0 ? <FixedProblems count={doneRows.length} rows={doneRows} /> : null}
    </div>
  )
}

/** Решённые проблемы — сворачиваемый блок в конце списка, не голый текст. */
function FixedProblems({ count, rows }: { count: number; rows: ReactNode[] }) {
  const [open, setOpen] = useState(true)
  return (
    <div className={css.problemFixed} data-open={open || undefined}>
      <button
        type="button"
        className={css.problemFixedToggle}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span>Исправлено: {count}</span>
        <span className={css.problemFixedChevron} aria-hidden>{open ? '▾' : '▸'}</span>
      </button>
      {open ? <div className={css.problemFixedList}>{rows}</div> : null}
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
  problemCells,
  problemRows = [],
  onlyProblems = false,
  focus = null,
  onCellChange,
  onCellFocus,
  onCellBlur,
}: {
  preview: ImportPreview
  setup: SheetSetup
  targetFields: readonly Field[]
  busy: boolean
  onName: (index: number, value: string) => void
  onType: (index: number, value: FieldType) => void
  onMap: (column: number, targetId: string) => void
  editing?: boolean
  /** Ячейки с открытыми проблемами (значения и предложения типов). */
  problemCells?: ReadonlySet<string>
  /** Строки решётки с открытыми проблемами, по возрастанию. */
  problemRows?: readonly number[]
  onlyProblems?: boolean
  /** Куда прокрутить и что подсветить после перехода из панели проблем. */
  focus?: ProblemFocus | null
  /** Правка ячейки прямо в предпросмотре: row/col — индексы решётки. */
  onCellChange?: (row: number, col: number, value: string) => void
  onCellFocus?: (row: number, col: number) => void
  onCellBlur?: (row: number, col: number) => void
}) {
  const append = setup.destination.kind === 'existing'
  const grid = setup.grid
  const hasHeader = grid.length > 0
  const rowOffset = hasHeader ? 1 : 0
  const allRows = Array.from({ length: Math.max(0, Math.min(grid.length - rowOffset, PREVIEW_LIMIT)) }, (_, index) => index + rowOffset)
  const shownRows = onlyProblems ? problemRows.slice(0, PREVIEW_LIMIT) : allRows
  const tableRef = useRef<HTMLTableElement>(null)

  useEffect(() => {
    const table = tableRef.current
    if (!focus || !table) return
    const cell = focus.row !== undefined
      ? table.querySelector<HTMLElement>(`td[data-cell="${cellKey(focus.row, focus.col)}"]`)
      : null
    const target = cell ?? table.querySelector<HTMLElement>(`th[data-col="${focus.col}"]`)
    if (!target) return
    target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
    target.setAttribute('data-focus', '')
    const timer = window.setTimeout(() => target.removeAttribute('data-focus'), 1600)
    return () => {
      window.clearTimeout(timer)
      target.removeAttribute('data-focus')
    }
  }, [focus])

  return (
    <div className={css.previewScroll}>
      <table ref={tableRef} aria-label="Предпросмотр данных" className={css.previewTable}>
        <thead>
          <tr>
            {preview.fields.map((field, index) => {
              const numeric = field.type === 'number' || field.type === 'count' || field.type === 'rollup'
              return (
              <th key={field.id} data-col={index} className={numeric ? css.numCell : undefined}>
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
              )
            })}
          </tr>
        </thead>
        <tbody>
          {onCellChange
            ? shownRows.map((row) => {
                const line = grid[row] ?? []
                return (
                  <tr key={row}>
                    {preview.fields.map((field, col) => {
                      const text = line[col] ?? ''
                      const numeric = field.type === 'number' || field.type === 'count' || field.type === 'rollup'
                      const problem = problemCells?.has(cellKey(row, col))
                      return (
                        <td
                          key={field.id}
                          data-cell={cellKey(row, col)}
                          className={numeric ? css.numCell : undefined}
                          data-problem={problem || undefined}
                        >
                          <input
                            className={css.previewCellInput}
                            aria-label={`Строка ${row}, колонка ${field.name}`}
                            value={text}
                            disabled={busy}
                            onFocus={() => onCellFocus?.(row, col)}
                            onBlur={() => onCellBlur?.(row, col)}
                            onChange={(event) => onCellChange(row, col, event.target.value)}
                          />
                        </td>
                      )
                    })}
                  </tr>
                )
              })
            : preview.rows.slice(0, PREVIEW_LIMIT).map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {preview.fields.map((field) => {
                    const text = formatCell(field, row[field.id])
                    const numeric = field.type === 'number' || field.type === 'count' || field.type === 'rollup'
                    return (
                      <td key={field.id} title={text} className={numeric ? css.numCell : undefined}>
                        {text || <span style={{ color: 'var(--sc-text-3)' }}>—</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
          {onCellChange && onlyProblems && shownRows.length === 0 ? (
            <tr>
              <td colSpan={Math.max(1, preview.fields.length)} className={css.hint}>
                Проблемных строк нет
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  )
}

export function Summary({
  lines,
  issues,
  afterNote,
  children,
}: {
  lines: readonly string[]
  issues: readonly PlanIssue[]
  afterNote?: string
  children?: ReactNode
}) {
  return (
    <div className={css.planNote}>
      <h2 className={css.planNoteTitle}>Что произойдёт</h2>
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
      {afterNote ? <p className={css.hint}>{afterNote}</p> : null}
      {children}
    </div>
  )
}

export type ClashKind = 'rename' | 'append'

/**
 * Выбор для листов, чьи названия совпали с существующими таблицами. До выбора —
 * янтарная плашка с радио-карточками; после — нейтральная, с итогом. Выбор сам
 * ничего не пишет: родитель пересчитывает план.
 */
export function NameClashChoice({
  names,
  renamed,
  choice,
  busy,
  onChoose,
}: {
  names: readonly string[]
  renamed: readonly string[]
  choice: ClashKind | null
  busy: boolean
  onChoose: (kind: ClashKind) => void
}) {
  const groupName = useId()
  const list = names.map((name) => `«${name}»`).join(', ')
  const options: { kind: ClashKind; title: string; text: string }[] = [
    {
      kind: 'rename',
      title: 'Добавить (2) к названию',
      text: `Новые таблицы: ${renamed.map((name) => `«${name}»`).join(', ')}.`,
    },
    {
      kind: 'append',
      title: 'Добавить строки в существующие',
      text: `Строки запишутся в ${list}. Новые таблицы не создаются.`,
    },
  ]
  const outcome = choice === 'rename'
    ? `Листы станут новыми таблицами: ${renamed.map((name) => `«${name}»`).join(', ')}.`
    : choice === 'append'
      ? `Строки запишутся в существующие таблицы ${list}. Новые таблицы не создаются.`
      : null

  return (
    <div className={css.clashBox} data-resolved={choice ? true : undefined}>
      <p className={css.clashTitle}>
        Таблицы с такими названиями уже есть: {list}.{choice ? '' : ' Как их добавить?'}
      </p>
      {outcome ? (
        <p className={css.clashOutcome}>
          <ShellIcon name="check" className="size-[16px]" />
          <span>{outcome}</span>
        </p>
      ) : null}
      <div role="radiogroup" className={css.clashOptions} aria-label="Как добавить листы с совпадающими названиями">
        {options.map((option) => {
          const selected = choice === option.kind
          return (
            <label key={option.kind} className={css.clashOption} data-selected={selected || undefined}>
              <input
                type="radio"
                name={groupName}
                value={option.kind}
                className={css.clashRadio}
                checked={selected}
                disabled={busy}
                onChange={() => onChoose(option.kind)}
              />
              <span className={css.clashOptionTitle}>{option.title}</span>
              <span className={css.clashOptionText}>{option.text}</span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

export function Results({
  setups,
  onRetry,
  onMore,
  onReset,
  busy,
  more,
  returnAppId,
  automaticApp = false,
  appHref,
}: {
  setups: readonly SheetSetup[]
  onRetry: () => void
  onMore: () => void
  onReset: () => void
  busy: boolean
  more: number
  returnAppId?: string
  automaticApp?: boolean
  appHref?: string
}) {
  const failed = setups.filter((setup) => setup.outcome?.status === 'failed')
  const [preparing, setPreparing] = useState(false)
  const ready = [...new Map(setups.flatMap(setup => setup.outcome?.tableId && ['done', 'repeat'].includes(setup.outcome.status)
    ? [[setup.outcome.tableId, { id: setup.outcome.tableId, name: setup.outcome.tableName || (setup.destination.kind === 'new' ? setup.destination.name : setup.name) }] as const] : [])).values()]
  const firstOk = setups.find(setup => setup.outcome?.tableId && (setup.outcome.status === 'done' || setup.outcome.status === 'repeat'))
  const firstTableHref = firstOk?.outcome?.tableId ? tableWorkLink(firstOk.outcome.tableId, true) : null
  const openAppHref = appHref || (returnAppId ? `/setup?app=${encodeURIComponent(returnAppId)}&step=data` : null)

  return (
    <section>
      <h2 className={css.groupLabel} style={{ fontSize: 16 }}>
        {failed.length ? 'Проверьте результат загрузки' : 'Данные в Scatta'}
      </h2>

      <ul className={css.resultList}>
        {setups.map((setup) => {
          const outcome = setup.outcome
          const ok = outcome?.status === 'done' || outcome?.status === 'repeat'
          const tableName = outcome?.tableName
            || (setup.destination.kind === 'new' ? setup.destination.name : setup.name)
          return (
            <li
              key={setup.name}
              className={css.resultRow}
              data-ok={ok || undefined}
              data-bad={outcome?.status === 'failed' || undefined}
            >
              {ok ? (
                <span className={css.resultIcon} aria-hidden>
                  <ShellIcon name="check" className="size-[14px]" />
                </span>
              ) : null}
              <div className={css.resultCopy}>
                {ok ? (
                  <>
                    <p className={css.resultTitle}>
                      {setup.destination.kind === 'new'
                        ? `Таблица «${tableName}» создана`
                        : `Таблица «${tableName}» обновлена`}
                    </p>
                    <p className={css.resultMeta}>
                      {outcome?.added === 0 && outcome.status === 'done'
                        ? 'без записей'
                        : (outcome?.text ?? '')}
                    </p>
                  </>
                ) : (
                  <>
                    <p className={css.resultTitle}>{setup.name}</p>
                    <p className={css.resultMeta}>{outcome ? outcome.text : 'Ещё не импортирован.'}</p>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {ready.length && !automaticApp && !returnAppId ? (
        <fieldset disabled={busy} className={css.stack} style={{ border: 0, margin: '20px 0 0', padding: 0, minWidth: 0 }}>
          <PrepareApp tables={ready} onPendingChange={setPreparing} />
        </fieldset>
      ) : null}

      <div className={css.resultActions}>
        {openAppHref ? (
          <Button href={openAppHref} disabled={busy || preparing}>
            {returnAppId && !appHref ? 'Вернуться к настройке приложения' : 'Открыть приложение'}
          </Button>
        ) : null}
        {firstTableHref ? (
          <Button
            href={firstTableHref}
            variant="secondary"
            disabled={busy || preparing}
            aria-label={firstOk ? `Открыть таблицу «${firstOk.outcome?.tableName || (firstOk.destination.kind === 'new' ? firstOk.destination.name : firstOk.name)}»` : 'Открыть таблицу'}
          >
            Открыть таблицу
          </Button>
        ) : null}
        <Button type="button" variant="ghost" onClick={more > 0 ? onMore : onReset} disabled={busy || preparing}>
          {more > 0 ? `Загрузить ещё ${more} ${sheetsWord(more)}` : 'Загрузить ещё'}
        </Button>
        {failed.length > 0 ? (
          <Button type="button" variant="secondary" onClick={onRetry} disabled={busy || preparing} loading={busy}>
            {`Повторить загрузку: ${failed.length}`}
          </Button>
        ) : null}
      </div>
    </section>
  )
}
