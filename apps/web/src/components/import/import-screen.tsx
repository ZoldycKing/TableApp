'use client'

import {
  applyImportFixes,
  applyStructureFixes,
  applyTypeCandidate,
  applyValueFixes,
  buildFromRows,
  cellKey,
  computePendingFormulas,
  countChangedCells,
  defaultStructureFixes,
  defaultValueFixes,
  detectStructure,
  detectTypeCandidates,
  detectValueProblems,
  fileIssueText,
  formulaFixStatus,
  normalizeAddress,
  openStructureCount,
  parseCsv,
  problemCellsForGrid,
  probeFile,
  recommendedStructureFixes,
  recommendedValueFixes,
  rememberClosed,
  typeCandidateDoneText,
  typeCandidateKey,
  valueIssueKey,
  valuesWord,
  type ErrorPolicy,
  type FileIssue,
  type ImportFixes,
  type ImportPreview,
  type SheetInfo,
  type StructureFixes,
  type StructureIssue,
  type TypeCandidate,
  type ValueFixes,
  type ValueIssue,
} from '@tableapp/import'
import { isComputed, newId, type Field, type FieldType } from '@tableapp/schema'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import {
  importSheetAction,
  inspectWorkbookAction,
  quotaAction,
  readSheetsAction,
  type Quota,
} from '@/app/import-actions'
import {
  blocked,
  blockerText,
  columnsWord,
  defaultSelection,
  emptyFixes,
  existingNameClashes,
  guessMapping,
  isImportable,
  planIssues,
  problemsWord,
  renamedClashNames,
  rowsWord,
  sheetProblems,
  sheetsWord,
  tooBig,
  uniqueName,
  unresolvedCaption,
  type PlanIssue,
  type SheetPlan,
  type SheetSetup,
} from '@/lib/import-plan'
import {
  Destination,
  isSoftFileIssue,
  NameClashChoice,
  PREVIEW_LIMIT,
  PreviewTable,
  Results,
  SheetPicker,
  SheetTabs,
  Summary,
  ValueProblemPanel,
  type ClashKind,
  type ProblemFocus,
  type SheetRepairUi,
} from './parts'
import { ImportGuideLink } from '@/components/marketing/import-guide'
import { Button, PageHeader, Select, ToastProvider, useToast } from '@/components/ui'
import { ShellIcon } from '@/components/shell/icons'
import css from '@/components/apps-workspace.module.css'

const STEPS = ['Файл', 'Листы', 'Проверка', 'Готово'] as const

function stepIndex(stage: 'file' | 'sheets' | 'plan' | 'result') {
  if (stage === 'file') return 0
  if (stage === 'sheets') return 1
  if (stage === 'plan') return 2
  return 3
}

function StepIndicator({ stage }: { stage: 'file' | 'sheets' | 'plan' | 'result' }) {
  const current = stepIndex(stage)
  const label = STEPS[current]!
  return (
    <>
      <ol className={css.steps} aria-label="Шаги загрузки">
        {STEPS.map((stepLabel, index) => (
          <li key={stepLabel} style={{ display: 'contents' }}>
            {index > 0 ? <span className={css.stepSep} aria-hidden /> : null}
            <span
              className={css.step}
              data-state={index < current ? 'done' : index === current ? 'current' : 'todo'}
              aria-current={index === current ? 'step' : undefined}
            >
              <span className={css.stepIndex}>{index + 1}</span>
              {stepLabel}
            </span>
          </li>
        ))}
      </ol>
      <div className={css.stepsCompact} aria-label="Шаги загрузки">
        <p className={css.stepsCompactLabel}>
          Шаг {current + 1} из {STEPS.length} · {label}
        </p>
        <progress className={css.stepsProgress} max={STEPS.length} value={current + 1} />
      </div>
    </>
  )
}

/**
 * Импорт файла.
 *
 * Книга Excel — это почти всегда несколько листов, и раньше импорт брал
 * первый, а про остальные говорил строчкой мелким шрифтом. Теперь книга
 * проходит три шага: посмотреть, что внутри; выбрать листы и настроить
 * каждый; подтвердить и увидеть, что получилось по каждому листу отдельно.
 *
 * Файл живёт здесь, в браузере: на сервер он уходит дважды — на осмотр
 * и на чтение выбранных листов, — но нигде не сохраняется. Поэтому «дочитать
 * оставшиеся листы» работает, пока открыт этот экран, и перестаёт работать
 * после перезагрузки страницы: честнее так, чем держать чужие книги у себя.
 *
 * Ключ запуска (`runId`) заводится на файл. Он и защищает от второго комплекта
 * строк: сервер помнит, какие листы этим запуском уже записаны.
 */

export type ImportTarget = { id: string; name: string; fields: Field[] }

const CSV_SHEET = (fileName: string) => fileName.replace(/\.[^.]+$/, '') || 'Файл'

function writableFields(table: ImportTarget | undefined): Field[] {
  return table ? table.fields.filter((field) => !isComputed(field.type)) : []
}

type ClashChoice = {
  kind: ClashKind
  names: string[]
  renamedTo: string[]
  before: Record<string, Pick<SheetSetup, 'destination' | 'mapping'>>
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const emptyRepair = (): SheetRepairUi => ({
  fixes: emptyFixes(),
  manualFormulas: false,
  computeNote: null,
  structureFixes: defaultStructureFixes(),
})

/** Решётка с правками структуры, затем формул и ошибок. Исходник не меняется. */
function gridWithFixes(
  sourceGrid: string[][],
  info: SheetInfo,
  fixes: ImportFixes,
  structureFixes: StructureFixes,
): string[][] {
  const structured = applyStructureFixes(
    sourceGrid,
    info.structure ?? [],
    structureFixes,
    info.structureMeta ?? {},
  )
  const applied = applyImportFixes({
    grid: structured,
    pendingFormulas: info.pendingFormulas ?? [],
    errorCells: info.errorCells ?? [],
    fixes,
  })
  return applied.ok ? applied.grid : structured
}

/** Листы с занятым именем получают «(2)», не трогая уже выбранные имена. */
function renameClashes(list: SheetSetup[], tables: ImportTarget[]): SheetSetup[] {
  const next = list.map((item) => ({ ...item }))
  for (let index = 0; index < next.length; index += 1) {
    const item = next[index]!
    if (item.destination.kind !== 'new') continue
    const current = item.destination.name.trim()
    if (!tables.some((table) => sameName(table.name, current))) continue
    const taken = [
      ...tables.map((table) => table.name),
      ...next.flatMap((other, otherIndex) => (otherIndex === index || other.destination.kind !== 'new' ? [] : [other.destination.name])),
    ]
    next[index] = { ...item, destination: { kind: 'new', name: uniqueName(current, taken) } }
  }
  return next
}

/** Листы с занятым именем пишутся строками в уже существующую таблицу. */
function appendClashes(list: SheetSetup[], tables: ImportTarget[]): SheetSetup[] {
  return list.map((item) => {
    if (item.destination.kind !== 'new') return item
    const name = item.destination.name
    const match = tables.find((table) => sameName(table.name, name))
    if (!match) return item
    const built = buildFromRows(item.grid, {
      typeOverrides: item.typeOverrides,
      nameOverrides: item.nameOverrides,
    })
    return {
      ...item,
      destination: { kind: 'existing', tableId: match.id },
      mapping: guessMapping(built, writableFields(match)),
    }
  })
}

export function ImportScreen(props: { tables?: ImportTarget[]; target?: ImportTarget; returnAppId?: string; automaticApp?: boolean }) {
  return (
    <ToastProvider>
      <ImportScreenBody {...props} />
    </ToastProvider>
  )
}

/** То, что нужно, чтобы отменить одно действие на листе. */
type SheetSnapshot = Pick<SheetSetup, 'name' | 'grid' | 'info' | 'valueFixes' | 'typeOverrides'>

type UndoEntry = { keys: string[]; snapshot: SheetSnapshot }

function changeMessage(changed: number, removed: number, closed: number, pendingTypes = 0): string {
  let base = `Закрыто проблем: ${closed} ${problemsWord(closed)}`
  if (changed > 0 && removed > 0) base = `Исправлено ${changed} ${valuesWord(changed)}, удалено ${removed} ${rowsWord(removed)}`
  else if (changed > 0) base = `Исправлено ${changed} ${valuesWord(changed)}`
  else if (removed > 0) base = `Удалено ${removed} ${rowsWord(removed)}`
  if (pendingTypes <= 0) return base
  const verb = pendingTypes === 1 ? 'требует' : 'требуют'
  return `${base} · ещё ${pendingTypes} ${verb} вашего решения`
}

function ImportScreenBody({ tables = [], target, returnAppId, automaticApp = false }: { tables?: ImportTarget[]; target?: ImportTarget; returnAppId?: string; automaticApp?: boolean }) {
  const toast = useToast()
  const [primarySheet, setPrimarySheet] = useState(''), [appHref, setAppHref] = useState('')
  const [clashChoice, setClashChoice] = useState<ClashChoice | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [stage, setStage] = useState<'file' | 'sheets' | 'plan' | 'result'>('file')
  useEffect(() => { toast.clear() }, [stage, toast])
  const [sheets, setSheets] = useState<SheetInfo[]>([])
  const [selected, setSelected] = useState<string[]>([])
  const [repairs, setRepairs] = useState<Record<string, SheetRepairUi>>({})
  const [fileIssues, setFileIssues] = useState<FileIssue[]>([])
  const [dismissedFileIssues, setDismissedFileIssues] = useState<Set<string>>(() => new Set())
  const [setups, setSetups] = useState<SheetSetup[]>([])
  const [active, setActive] = useState<string>('')
  const [quota, setQuota] = useState<Quota | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** Имя файла при fatal на шаге «Файл» — показываем внутри дропзоны. */
  const [errorFileName, setErrorFileName] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [editingColumns, setEditingColumns] = useState(false)
  const [onlyProblems, setOnlyProblems] = useState(false)
  const [focus, setFocus] = useState<ProblemFocus | null>(null)
  const [lastUndo, setLastUndo] = useState<UndoEntry | null>(null)
  const cellEdit = useRef<{ row: number; col: number; value: string; snapshot: SheetSnapshot } | null>(null)
  const [busy, startBusy] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)
  const runId = useRef<string>(newId('run'))
  const operation = useRef(false)
  const pendingFileName = useRef<string | null>(null)
  const perform = (work: () => Promise<void>, message: string) => {
    if (operation.current) return
    operation.current = true
    setError(null)
    setErrorFileName(null)
    startBusy(async () => {
      try { await work() } catch {
        setError(message)
        setErrorFileName(pendingFileName.current)
      }
      finally { operation.current = false }
    })
  }

  const failFile = (chosen: File, message: string) => {
    setError(message)
    setErrorFileName(chosen.name)
    pendingFileName.current = chosen.name
    setFile(null)
  }

  const repairOf = (name: string): SheetRepairUi => repairs[name] ?? emptyRepair()

  const patchRepair = (name: string, change: Partial<SheetRepairUi> | ((current: SheetRepairUi) => SheetRepairUi)) => {
    setRepairs((previous) => {
      const current = previous[name] ?? emptyRepair()
      const next = typeof change === 'function' ? change(current) : { ...current, ...change }
      return { ...previous, [name]: next }
    })
  }

  const patchFixes = (name: string, change: Partial<ImportFixes> | ((fixes: ImportFixes) => ImportFixes)) => {
    patchRepair(name, (current) => ({
      ...current,
      fixes: typeof change === 'function' ? change(current.fixes) : { ...current.fixes, ...change },
    }))
  }

  const tableById = useMemo(() => new Map(tables.map((table) => [table.id, table])), [tables])
  const setup = setups.find((item) => item.name === active) ?? setups[0] ?? null
  useEffect(() => { setLastUndo(null); toast.clear() }, [active, toast])

  /** Предпросмотр считаем только для открытого листа: их бывает пять. */
  const previewState: { preview: ImportPreview | null; error: string | null } = useMemo(() => {
    if (!setup) return { preview: null, error: null }
    try {
      return { preview: buildFromRows(setup.grid, {
        typeOverrides: setup.typeOverrides,
        nameOverrides: setup.nameOverrides,
      }), error: null }
    } catch (cause) {
      return { preview: null, error: cause instanceof Error ? cause.message : 'Не удалось разобрать лист' }
    }
    // Сопоставление в зависимостях не участвует намеренно: разбор от него
    // не меняется, а лишний пересчёт на файле в двадцать тысяч строк заметен.
  }, [setup?.name, setup?.grid, setup?.typeOverrides, setup?.nameOverrides])
  const preview = previewState.preview
  const valueIssues = useMemo(
    () => (setup ? detectValueProblems(setup.grid) : []),
    [setup?.grid],
  )
  const typeCandidates = useMemo(
    () => (setup ? detectTypeCandidates(setup.grid) : []),
    [setup?.grid],
  )
  const typeDecisions = setup?.valueFixes.typeDecisions
  const openTypeCandidates = useMemo(
    () => typeCandidates.filter((candidate) => !typeDecisions?.[typeCandidateKey(candidate.column)]),
    [typeCandidates, typeDecisions],
  )
  const valueProblemCells = useMemo(() => {
    const cells = problemCellsForGrid(valueIssues, setup?.valueFixes ?? defaultValueFixes(), setup?.grid[0]?.length ?? 0)
    for (const candidate of openTypeCandidates) {
      for (const cell of candidate.outliers) cells.add(cellKey(cell.row, cell.col))
    }
    return cells
  }, [valueIssues, setup?.valueFixes, setup?.grid, openTypeCandidates])
  const problemRows = useMemo(() => {
    const rows = new Set<number>()
    for (const key of valueProblemCells) rows.add(Number(key.split(':')[0]))
    return [...rows].filter((row) => row > 0 && row < (setup?.grid.length ?? 0)).sort((a, b) => a - b)
  }, [valueProblemCells, setup?.grid.length])

  const reset = () => {
    setFile(null)
    setStage('file')
    setSheets([])
    setSelected([])
    setRepairs({})
    setFileIssues([])
    setDismissedFileIssues(new Set())
    setClashChoice(null)
    setSetups([])
    setActive('')
    setError(null)
    setErrorFileName(null)
    setEditingColumns(false)
    setPrimarySheet(''); setAppHref('')
    runId.current = newId('run')
    if (inputRef.current) inputRef.current.value = ''
  }

  /** Заготовка настроек листа: куда положить и как назвать. */
  const makeSetup = useCallback(
    (
      name: string,
      sourceGrid: string[][],
      info: SheetInfo,
      taken: string[],
      firstFree: boolean,
      fixes: ImportFixes = emptyFixes(),
      structureFixes: StructureFixes = defaultStructureFixes(),
    ): SheetSetup => {
      const grid = gridWithFixes(sourceGrid, info, fixes, structureFixes)
      const base: SheetSetup = {
        name,
        grid,
        sourceGrid: sourceGrid.map((row) => [...row]),
        info,
        fixes,
        typeOverrides: {},
        nameOverrides: {},
        destination: { kind: 'new', name: uniqueName(name, taken) },
        mapping: {},
        valueFixes: defaultValueFixes(),
        outcome: null,
      }

      // Пришли со страницы таблицы: первый лист по умолчанию идёт в неё.
      if (target && firstFree) {
        const built = buildFromRows(grid)
        return {
          ...base,
          destination: { kind: 'existing', tableId: target.id },
          mapping: guessMapping(built, writableFields(target)),
        }
      }
      return base
    },
    [target],
  )

  const applyStructureToSetup = (name: string, structureFixes: StructureFixes, fixes: ImportFixes) => {
    setSetups((previous) =>
      previous.map((item) => {
        if (item.name !== name) return item
        return {
          ...item,
          fixes,
          grid: gridWithFixes(item.sourceGrid, item.info, fixes, structureFixes),
        }
      }),
    )
  }

  const readFile = async (chosen: File) => {
      setError(null)
      setErrorFileName(null)
      pendingFileName.current = chosen.name
      reset()
      setFile(chosen)


      // Старый формат .xls — это не zip с XML, а бинарник совсем другого
      // устройства. Сказать об этом честно полезнее, чем выдать ошибку разбора.
      if (/\.xls$/i.test(chosen.name) && !/\.(xlsx|xlsm)$/i.test(chosen.name)) {
        failFile(chosen, fileIssueText({ kind: 'xls' }))
        return
      }
      if (!/\.(xlsx|xlsm|csv)$/i.test(chosen.name)) {
        failFile(chosen, 'Выберите файл Excel (.xlsx, .xlsm) или CSV.')
        return
      }

      /*
       * Размер проверяем здесь, до отправки: запрос с книгой на двадцать
       * мегабайт обрывается на транспорте, и человек видит пустой экран
       * вместо объяснения. Сервер проверяет то же самое ещё раз.
       */
      const big = tooBig(chosen.size)
      if (big) {
        failFile(chosen, big)
        return
      }

      if (/\.(xlsx|xlsm)$/i.test(chosen.name)) {
        const form = new FormData()
        form.set('file', chosen)
        const result = await inspectWorkbookAction(form)
        if (!result.ok) {
          failFile(chosen, result.error)
          return
        }
        const issues = result.fileIssues ?? []
        setFileIssues(issues)
        setSheets(result.sheets)
        setQuota(result.quota)
        setSelected(defaultSelection(result.sheets))
        setStage('sheets')
        const single = result.sheets.length === 1 ? result.sheets[0] : null
        const softOpen = issues.some((issue) => isSoftFileIssue(issue))
        const structureOpen = (single?.structure?.length ?? 0) > 0
        // Один чистый лист — сразу к проверке. Проблемы файла или структуры
        // оставляют на шаге «Листы», чтобы их было видно и можно было закрыть.
        if (single && !single.hidden && isImportable(single) && !softOpen && !structureOpen) {
          await loadWorkbookSelection(chosen, [single.name])
        }
        return
      }

      // CSV разбирается в браузере: лист один, выбирать нечего — кроме
      // структуры и мягких проблем файла (кодировка, разделитель).
      try {
        const bytes = new Uint8Array(await chosen.arrayBuffer())
        const probe = probeFile(bytes, chosen.name)
        if (probe.fatal) {
          failFile(chosen, probe.fatal)
          return
        }
        const grid = parseCsv(bytes)
        if (grid.length === 0) {
          failFile(chosen, 'Файл пуст или не содержит распознаваемых строк')
          return
        }
        const structure = detectStructure(grid)
        const built = buildFromRows(grid)
        if (built.rows.length === 0 && structure.length === 0) {
          failFile(chosen, 'В файле нет строк данных')
          return
        }
        const name = CSV_SHEET(chosen.name)
        const info: SheetInfo = {
          name,
          hidden: false,
          rows: built.rows.length,
          columns: built.fields.length,
          header: built.fields.map((field) => field.name),
          blockers: [],
          notes: built.rows.length === 0
            ? [{ kind: 'header_only', columns: built.fields.length, names: built.fields.map((field) => field.name) }]
            : [],
          pendingFormulas: [],
          errorCells: [],
          structure,
          structureMeta: {},
        }
        const softIssues = probe.issues.filter(isSoftFileIssue)
        setFileIssues(probe.issues)
        setQuota(await quotaAction())
        if (structure.length > 0 || softIssues.length > 0) {
          const repair = emptyRepair()
          setSheets([info])
          setSelected([name])
          setRepairs({ [name]: repair })
          setSetups([makeSetup(name, grid, info, [], true, emptyFixes(), repair.structureFixes ?? defaultStructureFixes())])
          setActive(name)
          setStage('sheets')
        } else {
          setSetups([makeSetup(name, grid, info, [], true)])
          setActive(name)
          setStage('plan')
        }
      } catch (cause) {
        /*
         * Сюда приходит и разбор CSV, и обрыв запроса к серверу. Без этого
         * обрыв уходил в необработанное отклонение промиса: в консоли ошибка,
         * на экране — ничего.
         */
        setError(
          cause instanceof Error && cause.message
            ? `Не удалось прочитать файл: ${cause.message}`
            : 'Не удалось прочитать файл',
        )
        setFile(null)
      }
  }

  /** Загрузить строки выбранных листов и перейти к настройке. */
  async function loadWorkbookSelection(book: File, names: string[]) {
      const form = new FormData()
      form.set('file', book)
      form.set('sheets', JSON.stringify(names))

      let result: Awaited<ReturnType<typeof readSheetsAction>>
      try {
        result = await readSheetsAction(form)
      } catch (cause) {
        setError(
          cause instanceof Error && cause.message
            ? `Не удалось прочитать листы: ${cause.message}`
            : 'Не удалось прочитать листы',
        )
        return
      }

      if (!result.ok) {
        setError(result.error)
        return
      }
      setQuota(result.quota)

      const accepted = result.sheets.filter(sheet => sheet.info.blockers.length === 0 && sheet.grid.length > 0)
      const rejected = result.sheets.filter(sheet => !accepted.includes(sheet)).map(sheet => `${sheet.name}: ${sheet.info.blockers.map(blockerText).join(' ') || 'На листе нет данных.'}`)
      setSetups((previous) => {
        const kept = previous.filter((item) => item.outcome !== null)
        const taken = kept.map((item) => (item.destination.kind === 'new' ? item.destination.name : ''))
        const next = [...kept]

        for (const sheet of accepted) {
          // Лист, у которого уже есть итог, второй раз в список не попадает:
          // его судьба решена, и настраивать его заново не нужно.
          if (next.some((item) => item.name === sheet.name)) continue
          const already = previous.find((item) => item.name === sheet.name && item.outcome === null)
          if (already) {
            next.push(already)
            taken.push(already.destination.kind === 'new' ? already.destination.name : '')
            continue
          }
          const free = target ? !next.some((item) => item.destination.kind === 'existing' && item.destination.tableId === target.id) : false
          const repair = repairs[sheet.name] ?? emptyRepair()
          const made = makeSetup(
            sheet.name,
            sheet.grid,
            sheet.info,
            taken,
            free,
            repair.fixes,
            repair.structureFixes ?? defaultStructureFixes(),
          )
          taken.push(made.destination.kind === 'new' ? made.destination.name : '')
          next.push(made)
        }
        return next
      })

      setError(rejected.length > 0 ? `Эти листы импортировать нельзя — ${rejected.join(' · ')}` : null)
      setActive(accepted[0]?.name ?? '')
      if (accepted.length) setStage('plan')
  }
  const loadSelected = () => {
    if (!file || selected.length === 0) return
    // CSV уже разобран в браузере — сетки в setups, на сервер за строками не ходим.
    if (/\.csv$/i.test(file.name)) {
      const ready = setups.filter((item) => selected.includes(item.name))
      if (ready.length === 0) return
      setSetups(ready)
      setActive(ready[0]!.name)
      setStage('plan')
      return
    }
    perform(() => loadWorkbookSelection(file, selected), 'Не удалось прочитать листы. Попробуйте ещё раз.')
  }

  const onStructureFix = (name: string, issue: StructureIssue) => {
    const sheet = sheets.find((item) => item.name === name)
    if (!sheet) return
    const current = repairOf(name)
    const one = recommendedStructureFixes([issue])
    const structureFixes: StructureFixes = {
      ...(current.structureFixes ?? defaultStructureFixes()),
      ...one,
      resolved: {
        ...(current.structureFixes?.resolved ?? {}),
        ...(one.resolved ?? {}),
      },
    }
    patchRepair(name, { structureFixes })
    applyStructureToSetup(name, structureFixes, current.fixes)
  }

  const onStructureUndo = (name: string, kind: StructureIssue['kind']) => {
    const current = repairOf(name)
    const structureFixes: StructureFixes = {
      ...(current.structureFixes ?? defaultStructureFixes()),
      resolved: { ...(current.structureFixes?.resolved ?? {}), [kind]: false },
    }
    patchRepair(name, { structureFixes })
  }

  const onDismissFileIssue = (kind: string) => {
    setDismissedFileIssues((previous) => new Set(previous).add(kind))
  }

  /**
   * Считает формулы листа без значения. Ошибка чтения возвращается текстом,
   * а не бросается: при автоисправлении один лист не должен валить остальные.
   */
  const calculate = async (name: string, openEditor: boolean): Promise<{ resolved: number; error: string | null }> => {
    if (!file) return { resolved: 0, error: null }
    const form = new FormData()
    form.set('file', file)
    form.set('sheets', JSON.stringify([name]))
    const result = await readSheetsAction(form)
    if (!result.ok) return { resolved: 0, error: result.error }
    const sheet = result.sheets[0]
    if (!sheet) return { resolved: 0, error: 'Не удалось прочитать лист' }

    const current = repairOf(name)
    const before = formulaFixStatus(sheet.info.pendingFormulas, current.fixes.formulaValues).fixed
    const { values, results } = computePendingFormulas(
      sheet.grid,
      sheet.info.pendingFormulas,
      current.fixes.formulaValues,
    )
    const failed = Object.values(results).filter((item) => !item.ok).length
    const computed = Object.values(results).filter((item) => item.ok).length
    patchRepair(name, (latest) => ({
      ...latest,
      fixes: { ...latest.fixes, formulaValues: values },
      // Полный успех — сворачиваем редактор; UI покажет «Все формулы заполнены».
      manualFormulas: openEditor ? failed > 0 : latest.manualFormulas,
      computeNote:
        failed > 0
          ? `Не удалось посчитать ${failed} из ${sheet.info.pendingFormulas.length}. Введите значение.`
          : computed > 0
            ? null
            : 'Нечего считать.',
    }))
    // Актуальные формулы/адреса после чтения — на случай расхождения с осмотром.
    setSheets((previous) =>
      previous.map((item) => (item.name === name ? { ...item, ...sheet.info, name: item.name } : item)),
    )
    const after = formulaFixStatus(sheet.info.pendingFormulas, values).fixed
    return { resolved: after - before, error: null }
  }

  const computeSheet = (name: string) => {
    perform(async () => {
      const outcome = await calculate(name, true)
      if (outcome.error) setError(outcome.error)
    }, 'Не удалось посчитать формулы. Попробуйте ещё раз.')
  }

  /**
   * Безопасные правки разом: структура — рекомендуемыми правками, формулы —
   * пересчётом, ошибки — пустыми ячейками; мягкие проблемы файла закрываются.
   * Неразрешённое остаётся проблемой, его не придумываем за человека.
   */
  const autofixAll = () => {
    const softOpen = fileIssues.filter(
      (issue) => isSoftFileIssue(issue) && !dismissedFileIssues.has(issue.kind),
    )
    const targets = sheets.flatMap((sheet) => {
      if (!isImportable(sheet)) return []
      const repair = repairOf(sheet.name)
      const structureFixes = repair.structureFixes ?? defaultStructureFixes()
      const formulasOpen =
        sheet.pendingFormulas.length - formulaFixStatus(sheet.pendingFormulas, repair.fixes.formulaValues).fixed
      const errorOpen = !repair.errorChosen
        ? sheet.errorCells.length
        : repair.fixes.errorPolicy === 'manual'
          ? sheet.errorCells.filter((cell) => {
              const value = repair.fixes.errorValues[normalizeAddress(cell.address)] ?? repair.fixes.errorValues[cell.address]
              return value === undefined || String(value).trim() === ''
            }).length
          : 0
      // Структуру авточиним только у выбранных — как в задании.
      const structureOpen = selected.includes(sheet.name)
        ? openStructureCount(sheet.structure ?? [], structureFixes)
        : 0
      const open = formulasOpen + errorOpen + structureOpen
      if (open === 0) return []
      return [{
        name: sheet.name,
        open,
        formulasOpen,
        errorOpen,
        structureOpen,
        hasErrors: sheet.errorCells.length > 0,
        structure: sheet.structure ?? [],
      }]
    })
    const total = targets.reduce((sum, item) => sum + item.open, 0) + softOpen.length
    if (total === 0) return

    perform(async () => {
      let fixed = 0
      let failure: string | null = null

      if (softOpen.length > 0) {
        setDismissedFileIssues((previous) => {
          const next = new Set(previous)
          for (const issue of softOpen) next.add(issue.kind)
          return next
        })
        fixed += softOpen.length
      }

      for (const item of targets) {
        if (item.structureOpen > 0) {
          const current = repairOf(item.name)
          const recommended = recommendedStructureFixes(item.structure)
          const structureFixes: StructureFixes = {
            ...(current.structureFixes ?? defaultStructureFixes()),
            ...recommended,
            resolved: {
              ...(current.structureFixes?.resolved ?? {}),
              ...(recommended.resolved ?? {}),
            },
          }
          patchRepair(item.name, { structureFixes })
          applyStructureToSetup(item.name, structureFixes, current.fixes)
          fixed += item.structureOpen
        }
        if (item.hasErrors && item.errorOpen > 0) {
          patchRepair(item.name, (latest) => ({
            ...latest,
            errorChosen: true,
            errorsOpen: false,
            fixes: { ...latest.fixes, errorPolicy: 'blank' },
          }))
          fixed += item.errorOpen
        }
        if (item.formulasOpen > 0) {
          const outcome = await calculate(item.name, false)
          if (outcome.error) failure = outcome.error
          fixed += outcome.resolved
        }
      }
      if (failure) setError(failure)
      toast.push(
        `Исправлено ${fixed} из ${total}`,
        fixed === total ? 'ok' : 'info',
      )
    }, 'Не удалось исправить автоматически. Попробуйте ещё раз.')
  }

  const patch = (name: string, change: Partial<SheetSetup>) => {
    setSetups((previous) => previous.map((item) => (item.name === name ? { ...item, ...change } : item)))
  }

  const snapshotOf = (item: SheetSetup): SheetSnapshot => ({
    name: item.name,
    grid: item.grid,
    info: item.info,
    valueFixes: item.valueFixes,
    typeOverrides: item.typeOverrides,
  })

  const restoreSnapshot = (snapshot: SheetSnapshot) => {
    patch(snapshot.name, {
      grid: snapshot.grid,
      info: snapshot.info,
      valueFixes: snapshot.valueFixes,
      typeOverrides: snapshot.typeOverrides,
    })
    setLastUndo(null)
  }

  const pushUndo = (message: string, keys: string[], snapshot: SheetSnapshot) => {
    setLastUndo({ keys, snapshot })
    toast.clear()
    toast.push(message, 'ok', { label: 'Отменить', run: () => restoreSnapshot(snapshot) })
  }

  const undoLast = () => {
    if (lastUndo) restoreSnapshot(lastUndo.snapshot)
  }

  const runValueFix = (issues: ValueIssue[], pendingTypes = 0) => {
    if (!setup || issues.length === 0) return
    const before = snapshotOf(setup)
    const one = recommendedValueFixes(issues)
    let valueFixes: ValueFixes = {
      ...setup.valueFixes,
      ...one,
      resolved: { ...(setup.valueFixes.resolved ?? {}), ...(one.resolved ?? {}) },
      cellEdits: { ...(setup.valueFixes.cellEdits ?? {}) },
    }
    valueFixes = rememberClosed(valueFixes, issues)
    const nextGrid = applyValueFixes(setup.grid, issues, one)
    const dry = applyValueFixes(setup.grid, issues, { ...one, dropDuplicateRows: false })
    const changed = countChangedCells(setup.grid, dry)
    const removed = setup.grid.length - nextGrid.length
    patch(setup.name, {
      grid: nextGrid,
      valueFixes,
      info: { ...setup.info, rows: Math.max(0, nextGrid.length - 1) },
    })
    pushUndo(
      changeMessage(changed, removed, issues.length, pendingTypes),
      issues.map((issue) => valueIssueKey(issue)),
      before,
    )
  }

  const onValueFix = (issue: ValueIssue) => runValueFix([issue])

  const onValueAutofix = () => {
    if (!setup) return
    const open = detectValueProblems(setup.grid).filter((issue) => !(setup.valueFixes.resolved ?? {})[valueIssueKey(issue)])
    const pendingTypes = detectTypeCandidates(setup.grid).filter(
      (candidate) => !setup.valueFixes.typeDecisions?.[typeCandidateKey(candidate.column)],
    ).length
    runValueFix(open, pendingTypes)
  }

  const decideType = (candidate: TypeCandidate, decision: 'accepted' | 'text') => {
    if (!setup) return
    const before = snapshotOf(setup)
    const key = typeCandidateKey(candidate.column)
    const valueFixes: ValueFixes = {
      ...setup.valueFixes,
      typeDecisions: { ...(setup.valueFixes.typeDecisions ?? {}), [key]: { decision, candidate } },
    }
    if (decision === 'accepted') {
      patch(setup.name, {
        grid: applyTypeCandidate(setup.grid, candidate),
        typeOverrides: { ...setup.typeOverrides, [candidate.column]: candidate.suggested },
        valueFixes,
      })
    } else {
      patch(setup.name, { valueFixes })
    }
    pushUndo(typeCandidateDoneText(candidate, decision), [key], before)
  }

  const onPreviewCellFocus = (row: number, col: number) => {
    if (!setup) return
    cellEdit.current = { row, col, value: setup.grid[row]?.[col] ?? '', snapshot: snapshotOf(setup) }
  }

  const onPreviewCellBlur = (row: number, col: number) => {
    const started = cellEdit.current
    cellEdit.current = null
    if (!setup || !started || started.row !== row || started.col !== col) return
    if ((setup.grid[row]?.[col] ?? '') === started.value) return
    pushUndo('Значение изменено', [`cell:${row}:${col}`], started.snapshot)
  }

  const jumpTo = (target: { row?: number; col: number }) => setFocus({ ...target, nonce: Date.now() })

  const onPreviewCellChange = (row: number, col: number, value: string) => {
    if (!setup) return
    const grid = setup.grid.map((line) => [...line])
    while (grid.length <= row) grid.push([])
    const line = grid[row]!
    while (line.length <= col) line.push('')
    line[col] = value
    const key = `${row}:${col}`
    patch(setup.name, {
      grid,
      valueFixes: {
        ...setup.valueFixes,
        cellEdits: { ...(setup.valueFixes.cellEdits ?? {}), [key]: value },
      },
    })
  }

  const chooseTable = (tableId: string | null) => {
    if (!setup || !preview) return
    if (tableId === null) {
      const taken = setups
        .filter((item) => item.name !== setup.name && item.destination.kind === 'new')
        .map((item) => (item.destination.kind === 'new' ? item.destination.name : ''))
      patch(setup.name, { destination: { kind: 'new', name: uniqueName(setup.name, taken) }, mapping: {} })
      return
    }
    patch(setup.name, {
      destination: { kind: 'existing', tableId },
      mapping: guessMapping(preview, writableFields(tableById.get(tableId))),
    })
  }

  /** Одно поле таблицы принимает только одну колонку файла. */
  const chooseTarget = (column: number, targetId: string) => {
    if (!setup) return
    const next: Record<number, string> = {}
    for (const [source, field] of Object.entries(setup.mapping)) {
      if (Number(source) !== column && field !== targetId) next[Number(source)] = field
    }
    if (targetId !== '') next[column] = targetId
    patch(setup.name, { mapping: next })
  }

  const pending = setups.filter((item) => item.outcome === null || item.outcome.status === 'failed')

  const plans: SheetPlan[] = pending.map((item) => ({
    sheet: item.name,
    rows: item.info.rows,
    destination:
      item.destination.kind === 'new'
        ? { kind: 'new', name: item.destination.name }
        : {
            kind: 'existing',
            tableId: item.destination.tableId,
            tableName: tableById.get(item.destination.tableId)?.name ?? 'таблица',
            mapped: Object.keys(item.mapping).length,
          },
  }))

  const issues: PlanIssue[] = planIssues(plans, {
    rowsLeft: quota?.rowsLeft ?? null,
    tablesLeft: quota?.tablesLeft ?? null,
    existingTables: tables.map((table) => table.name),
  })

  const nameClashes = existingNameClashes(plans, tables.map((table) => table.name))

  const clashNamesShown = clashChoice?.names ?? nameClashes
  const renamedShown = clashChoice?.kind === 'rename' ? clashChoice.renamedTo : renamedClashNames(clashNamesShown)
  const clashPending = nameClashes.length > 0 && clashChoice === null
  const summaryIssues = issues.filter((issue) => issue.code !== 'name-clash')
  const tariffBlocked = issues.some((issue) => issue.code === 'tariff' && issue.level === 'block')
  const uploadBlocked = plans.length > 0 && (clashPending || blocked(issues))
  const uploadReason = !uploadBlocked
    ? null
    : clashPending
      ? 'Выберите, что делать с дубликатами'
      : tariffBlocked
        ? 'Не хватает места в тарифе'
        : 'Исправьте ошибку выше, чтобы загрузить'

  /**
   * Выбор для совпавших названий. Перед применением откатываем прошлый выбор,
   * поэтому переключение между вариантами не копит переименования.
   */
  const chooseClash = (kind: ClashKind) => {
    const clashingNewName = (destination: SheetSetup['destination']): string | null =>
      destination.kind === 'new' && tables.some((table) => sameName(table.name, destination.name)) ? destination.name : null
    const before = clashChoice?.before ?? Object.fromEntries(
      pending.flatMap((item) => (clashingNewName(item.destination) ? [[item.name, { destination: item.destination, mapping: item.mapping }] as const] : [])),
    )
    const restored = setups.map((item) => (before[item.name] ? { ...item, ...before[item.name]! } : item))
    const applied = kind === 'rename' ? renameClashes(restored, tables) : appendClashes(restored, tables)
    const names = clashChoice?.names ?? [...new Set(Object.values(before).flatMap((item) => {
      const clashing = clashingNewName(item.destination)
      const match = clashing ? tables.find((table) => sameName(table.name, clashing)) : undefined
      return match ? [match.name] : []
    }))]
    const renamedTo = kind === 'rename'
      ? Object.keys(before).map((name) => {
        const destination = applied.find((other) => other.name === name)?.destination
        return destination?.kind === 'new' ? destination.name : name
      })
      : []
    setSetups(applied)
    setClashChoice({ kind, names, renamedTo, before })
  }

  const lines = plans.map((plan) => {
    const rowsLabel = plan.rows === 0 ? 'без записей' : `${plan.rows} ${rowsWord(plan.rows)}`
    return plan.destination.kind === 'new'
      ? `Лист «${plan.sheet}» станет новой таблицей «${plan.destination.name}» (${rowsLabel}).`
      : `Строки листа «${plan.sheet}» добавятся в таблицу «${plan.destination.tableName}» (${rowsLabel}).`
  })

  /**
   * Запуск.
   *
   * Листы идут по одному и каждый — сам по себе: свой ответ, своя ошибка,
   * свой повтор. Уже записанные пропускаются, поэтому «повторить неудавшиеся»
   * не трогает удавшиеся, а сервер по ключу запуска не пустит второй комплект
   * строк, даже если ответ до нас не дошёл.
   */
  const run = (only?: readonly string[]) => {
    perform(async () => {
      const confirmed = new Map(setups.filter(item => item.outcome && ['done', 'repeat'].includes(item.outcome.status)).map(item => [item.name, item.outcome!.tableId]))
      for (const item of setups) {
        if (only && !only.includes(item.name)) continue
        if (item.outcome?.status === 'done' || item.outcome?.status === 'repeat') continue

        const built = buildFromRows(item.grid, {
          typeOverrides: item.typeOverrides,
          nameOverrides: item.nameOverrides,
        })
        // Сервер заново применяет только формулы/ошибки к sourceGrid.
        // Структурные правки держим в состоянии отдельно и вшиваем сюда,
        // чтобы запись совпала с предпросмотром; сырой sourceGrid в setups не трогаем.
        const structureFixes = repairOf(item.name).structureFixes ?? defaultStructureFixes()
        const structuredSource = applyStructureFixes(
          item.sourceGrid,
          item.info.structure ?? [],
          structureFixes,
          item.info.structureMeta ?? {},
        )

        let result: Awaited<ReturnType<typeof importSheetAction>>
        try { result = await importSheetAction({
          runId: runId.current,
          sheet: item.name,
          fields: built.fields,
          rows: built.rows,
          sourceGrid: structuredSource,
          fixes: item.fixes,
          pendingFormulas: item.info.pendingFormulas,
          errorCells: item.info.errorCells,
          typeOverrides: item.typeOverrides,
          nameOverrides: item.nameOverrides,
          columnMapping: item.destination.kind === 'existing' ? item.mapping : undefined,
          destination:
            item.destination.kind === 'new'
              ? { kind: 'new', name: item.destination.name }
              : {
                  kind: 'existing',
                  tableId: item.destination.tableId,
                  mapping: {},
                },
        }) } catch { result = { ok: false, error: 'Не удалось получить ответ. Повторите загрузку: строки, уже сохранённые этим запуском, не добавятся второй раз.' } }
        if (result.ok) confirmed.set(item.name, result.tableId)

        patch(
          item.name,
          result.ok
            ? {
                outcome: {
                  status: result.repeat ? 'repeat' : 'done',
                  tableId: result.tableId,
                  added: result.added,
                  text: result.repeat
                    ? `Уже импортирован в этом запуске.`
                    : result.added === 0
                      ? 'без записей'
                      : `${result.added} ${rowsWord(result.added)}`,
                  tableName: result.tableName,
                },
              }
            : { outcome: { status: 'failed', tableId: null, added: 0, text: result.error, tableName: null } },
        )
      }
      setStage('result')
      if (automaticApp && setups.some(item => item.destination.kind === 'new') && setups.every(item => confirmed.get(item.name))) {
        const main = setups.find(item => item.name === primarySheet) ?? setups[0]!
        const href = `/import/${encodeURIComponent(runId.current)}?table=${encodeURIComponent(confirmed.get(main.name)!)}`
        setAppHref(href)
      }
      try { setQuota(await quotaAction()) } catch { /* The per-sheet result remains usable when the quota refresh fails. */ }
    }, 'Не удалось завершить загрузку. Попробуйте ещё раз.')
  }

  const targetFields = setup?.destination.kind === 'existing'
    ? writableFields(tableById.get(setup.destination.tableId))
    : []

  const notImported = sheets.filter(
    (sheet) => isImportable(sheet) && !setups.some((item) => item.name === sheet.name && item.outcome !== null),
  ).length

  const selectedOpen = sheets
    .filter((sheet) => selected.includes(sheet.name))
    .reduce((sum, sheet) => {
      const repair = repairOf(sheet.name)
      return sum + sheetProblems(
        sheet,
        repair.fixes,
        repair.errorChosen ?? false,
        repair.structureFixes ?? defaultStructureFixes(),
      ).open
    }, 0)
  const noneUsable = sheets.length > 0 && !sheets.some((sheet) => isImportable(sheet))
  const onlyHidden = sheets.length > 0 && !noneUsable && !sheets.some((sheet) => isImportable(sheet) && !sheet.hidden)

  const title = stage === 'result'
    ? 'Результат загрузки'
    : stage === 'plan'
      ? 'Проверьте данные'
      : stage === 'sheets'
        ? 'Выберите листы для загрузки'
        : target
          ? `Добавьте данные в «${target.name}»`
          : 'Загрузите свою таблицу'
  const subtitle = stage === 'result'
    ? 'Ниже показан результат для каждого листа.'
    : target
      ? 'Новые строки добавятся к существующим. Проверьте, в какие колонки попадут данные из файла.'
      : stage === 'plan'
        ? 'Сравните с исходным файлом. Если всё верно, загрузите данные в Scatta.'
        : stage === 'sheets'
          ? 'Выберите только те листы, с которыми будете работать в Scatta.'
          : 'Подойдёт Excel (.xlsx, .xlsm) или CSV. Вы проверите данные перед загрузкой.'

  const fileStageError = stage === 'file' && error
  const otherError = (!fileStageError && error) || previewState.error

  return (
    <main className={css.root}>
      <PageHeader title={title} subtitle={subtitle} />

      <StepIndicator stage={stage} />

      {(target?.fields ?? targetFields).some(field => field.name === 'Начальный остаток') ? (
        <p className={css.hint} style={{ marginBottom: 16 }}>
          При первом импорте перенесите количество на складе в «Начальный остаток». Вычисляемый «Остаток» напрямую не заполняется. Следующие поступления записывайте приёмками.
        </p>
      ) : null}

      {stage === 'file' && fileStageError ? (
        <div className={css.dropzone} data-error="" role="alert">
          <div className={css.dropErrorRow}>
            <span className={css.dropErrorIcon} aria-hidden>
              <ShellIcon name="warning" className="size-[20px]" />
            </span>
            <div className={css.dropErrorBody}>
              {errorFileName ? <p className={css.dropErrorName}>{errorFileName}</p> : null}
              <p className={css.dropErrorText}>{error}</p>
            </div>
          </div>
          <div className={css.dropErrorActions}>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setError(null)
                setErrorFileName(null)
                inputRef.current?.click()
              }}
            >
              Выбрать другой файл
            </Button>
          </div>
        </div>
      ) : null}

      {stage === 'file' && !fileStageError ? (
        <button
          type="button"
          disabled={busy}
          className={css.dropzone}
          data-dragging={dragging || undefined}
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            const dropped = event.dataTransfer.files[0]
            if (dropped) perform(() => readFile(dropped), 'Не удалось прочитать файл. Проверьте соединение и выберите его ещё раз.')
          }}
        >
          <span className={css.dropIcon} aria-hidden>
            <ShellIcon name="upload" className="size-[20px]" />
          </span>
          <p className={css.dropTitle}>
            {busy ? 'Читаем файл…' : target ? `Перетащите файл с данными для «${target.name}»` : 'Перетащите файл Excel или CSV'}
          </p>
          <p className={css.dropHint}>{busy ? 'Подготавливаем предпросмотр' : 'или нажмите, чтобы выбрать'}</p>
          <p className={css.dropLimit}>До 15 МБ · .xlsx, .xlsm, .csv</p>
        </button>
      ) : null}
      {stage === 'file' ? (
        <div className={css.fileFoot}>
          <p className={css.fileFootHint}>Исходный файл останется у вас и не изменится.</p>
          <ImportGuideLink className={css.fileFootLink} />
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept=".csv,.xlsx,.xlsm,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="hidden"
        aria-label="Файл Excel или CSV"
        disabled={busy}
        onChange={(event) => {
          const chosen = event.target.files?.[0]
          if (chosen) perform(() => readFile(chosen), 'Не удалось прочитать файл. Проверьте соединение и выберите его ещё раз.')
          event.target.value = ''
        }}
      />

      {otherError ? (
        <p role="alert" className={css.alert} style={{ marginTop: 16 }}>
          {error ?? previewState.error}
        </p>
      ) : null}

      {stage === 'sheets' ? (
        <section className={css.stack}>
          <div className={css.toolbar} style={{ marginTop: 0 }}>
            <div className={css.copy}>
              <h2 className={css.groupLabel} style={{ fontSize: 16 }}>
                {sheets.length === 1
                  ? 'В книге один лист'
                  : `В книге ${sheets.length} ${sheetsWord(sheets.length)}. Выберите, какие импортировать`}
              </h2>
              <p className={css.hint}>{file?.name}</p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={reset}>Другой файл</Button>
          </div>

          {noneUsable ? (
            <p className={css.warn}>
              Ни один лист этой книги импортировать нельзя — причина указана у каждого. Исправьте
              книгу и загрузите её снова.
            </p>
          ) : null}
          {onlyHidden ? (
            <p className={css.warn}>
              Подходящие листы в этой книге только скрытые. Сами они не выбираются: отметьте нужный
              вручную, если это те данные, которые вам нужны.
            </p>
          ) : null}

          <SheetPicker
            sheets={sheets}
            selected={selected}
            repairs={repairs}
            fileIssues={fileIssues}
            dismissedFileIssues={dismissedFileIssues}
            busy={busy}
            onToggle={(name, next) =>
              setSelected((previous) =>
                next ? [...previous, name] : previous.filter((item) => item !== name),
              )
            }
            onCompute={computeSheet}
            onToggleManual={(name, open) => patchRepair(name, { manualFormulas: open })}
            onFormulaValue={(name, address, value) =>
              patchFixes(name, (fixes) => ({
                ...fixes,
                formulaValues: { ...fixes.formulaValues, [normalizeAddress(address)]: value },
              }))
            }
            onErrorPolicy={(name, policy: ErrorPolicy) => patchRepair(name, (current) => ({
              ...current,
              errorChosen: true,
              errorsOpen: policy === 'manual',
              fixes: { ...current.fixes, errorPolicy: policy },
            }))}
            onErrorsOpen={(name, open) => patchRepair(name, { errorsOpen: open })}
            onAutofix={autofixAll}
            onDismissFileIssue={onDismissFileIssue}
            onStructureFix={onStructureFix}
            onStructureUndo={onStructureUndo}
            onErrorValue={(name, address, value) =>
              patchFixes(name, (fixes) => ({
                ...fixes,
                errorValues: { ...fixes.errorValues, [normalizeAddress(address)]: value },
              }))
            }
          />

          <div className={css.submitRow}>
            <Button
              type="button"
              disabled={busy || selected.length === 0}
              loading={busy}
              onClick={loadSelected}
            >
              {selected.length === 0 ? 'Выберите лист' : 'Проверить выбранные данные'}
            </Button>
            <p className={css.submitHint}>До проверки данные не сохраняются.</p>
            {selectedOpen > 0 ? <p className={css.submitHint}>{unresolvedCaption(selectedOpen)}</p> : null}
          </div>
        </section>
      ) : null}

      {stage === 'plan' && setup && preview ? (
        <section className={css.stack}>
          <div className={css.toolbar} style={{ marginTop: 0 }}>
            <div className={css.copy}>
              <p className={css.groupLabel}>
                {file?.name}
                {sheets.length > 0 ? <span className={css.hint}> · лист «{setup.name}»</span> : null}
              </p>
              <p className={css.hint}>
                {preview.fields.length} {columnsWord(preview.fields.length)}, {preview.rows.length} {rowsWord(preview.rows.length)}
                {preview.rows.length > PREVIEW_LIMIT ? ` · показаны первые ${PREVIEW_LIMIT}` : ''}
              </p>
            </div>
            <div className={css.acts} style={{ marginLeft: 0 }}>
              {sheets.length > 1 ? (
                <Button type="button" variant="secondary" size="sm" onClick={() => setStage('sheets')} disabled={busy}>
                  К листам
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={reset} disabled={busy}>
                Другой файл
              </Button>
            </div>
          </div>

          <SheetTabs setups={setups} active={setup.name} onSelect={setActive} />

          <Destination
            setup={setup}
            preview={preview}
            tables={tables}
            busy={busy}
            onName={(name) => patch(setup.name, { destination: { kind: 'new', name } })}
            onTable={chooseTable}
          />

          {preview.warnings.length > 0 ? (
            <ul className={css.warn} style={{ listStyle: 'none', paddingLeft: 12 }}>
              {preview.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}
          {setup.info.errorCells.length > 0 ? (
            <p className={css.hint}>
              {setup.fixes.errorPolicy === 'blank'
                ? 'Ошибки вычисления будут оставлены пустыми.'
                : setup.fixes.errorPolicy === 'zero'
                  ? 'Ошибки вычисления будут заменены на 0.'
                  : setup.fixes.errorPolicy === 'text'
                    ? 'Ошибки вычисления останутся текстом, как в файле.'
                    : 'Ошибки вычисления заменены значениями, которые вы ввели.'}
            </p>
          ) : null}

          <ValueProblemPanel
            issues={valueIssues}
            candidates={typeCandidates}
            fixes={setup.valueFixes}
            busy={busy}
            undoKeys={new Set(lastUndo?.keys ?? [])}
            onFix={onValueFix}
            onAutofix={onValueAutofix}
            onAccept={(candidate) => decideType(candidate, 'accepted')}
            onDismiss={(candidate) => decideType(candidate, 'text')}
            onUndoLast={undoLast}
            onJump={jumpTo}
            onlyProblems={onlyProblems}
            onOnlyProblemsChange={setOnlyProblems}
            problemRowCount={problemRows.length}
          />

          <div className={css.checkLayout}>
          <div className={css.stack}>
            <div className={css.toolbar} style={{ marginTop: 0 }}>
              <h2 className={css.groupLabel}>Ваши данные</h2>
              {setup.destination.kind === 'new' ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={busy}
                  aria-pressed={editingColumns}
                  onClick={() => setEditingColumns(value => !value)}
                >
                  {editingColumns ? 'Завершить настройку колонок' : 'Настроить колонки'}
                </Button>
              ) : null}
            </div>
            <PreviewTable
              preview={preview}
              setup={setup}
              targetFields={targetFields}
              busy={busy}
              editing={editingColumns}
              problemCells={valueProblemCells}
              problemRows={problemRows}
              onlyProblems={onlyProblems}
              focus={focus}
              onCellFocus={onPreviewCellFocus}
              onCellBlur={onPreviewCellBlur}
              onCellChange={onPreviewCellChange}
              onName={(index, value) =>
                patch(setup.name, { nameOverrides: { ...setup.nameOverrides, [index]: value } })
              }
              onType={(index, value: FieldType) =>
                patch(setup.name, { typeOverrides: { ...setup.typeOverrides, [index]: value } })
              }
              onMap={chooseTarget}
            />
          </div>

          <div className={`${css.stack} ${css.checkAside}`}>
            <Summary
              lines={lines}
              issues={summaryIssues}
              afterNote={automaticApp && setups.some(item => item.destination.kind === 'new')
                ? (setups.length > 1
                  ? undefined
                  : 'После загрузки откроется приложение со списком и карточками ваших данных.')
                : undefined}
            >
              {clashNamesShown.length > 0 ? (
                <NameClashChoice
                  names={clashNamesShown}
                  renamed={renamedShown}
                  choice={clashChoice?.kind ?? null}
                  busy={busy}
                  onChoose={chooseClash}
                />
              ) : null}
              {automaticApp && setups.some(item => item.destination.kind === 'new') && setups.length > 1 ? (
                <Select
                  label="Первым откроется раздел"
                  value={setups.find(item => item.name === primarySheet)?.name ?? setups[0]!.name}
                  disabled={busy}
                  onValue={setPrimarySheet}
                  options={setups.map(item => ({
                    value: item.name,
                    label: item.destination.kind === 'new' ? item.destination.name : tableById.get(item.destination.tableId)?.name ?? item.name,
                  }))}
                />
              ) : null}
            </Summary>

            {uploadReason && !busy ? <p className={css.submitReason} role="status">{uploadReason}</p> : null}
            <div className={css.submitRow}>
              <Button
                type="button"
                disabled={busy || plans.length === 0 || blocked(issues) || clashPending}
                loading={busy}
                onClick={() => run()}
              >
                {plans.length > 1 ? `Загрузить ${plans.length} ${sheetsWord(plans.length)}` : 'Загрузить данные'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  if (sheets.length > 1) setStage('sheets')
                  else reset()
                }}
              >
                Назад
              </Button>
            </div>
          </div>
          </div>
        </section>
      ) : null}

      {stage === 'result' ? (
        <Results
          setups={setups}
          busy={busy}
          more={notImported}
          returnAppId={returnAppId}
          automaticApp={automaticApp && setups.some(item => item.destination.kind === 'new')}
          appHref={appHref}
          onRetry={() => run(setups.filter((item) => item.outcome?.status === 'failed').map((item) => item.name))}
          onReset={reset}
          onMore={() => {
            setSelected(
              sheets
                .filter(
                  (sheet) =>
                    isImportable(sheet) &&
                    !setups.some((item) => item.name === sheet.name && item.outcome !== null),
                )
                .map((sheet) => sheet.name),
            )
            setStage('sheets')
          }}
        />
      ) : null}
    </main>
  )
}
