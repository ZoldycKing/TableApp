'use client'

import type { Field, Sort, View } from '@tableapp/schema'
import { isComputed, newId, operatorsFor, positionBetween } from '@tableapp/schema'
import { deleteFieldAction } from '@/app/field-actions'
import Link from 'next/link'
import { TableActionsMenu } from './table-actions-menu'
import { useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import {
  deleteRowAction,
  renameFieldAction,
  restoreRowAction,
  setCellAction,
  type ActionResult,
} from '@/app/actions'
import {
  createViewAction,
  deleteViewAction,
  renameViewAction,
  updateViewConfigAction,
} from '@/app/view-actions'
import { applyView, countFilters, visibleFields } from '@/lib/apply-view'
import { tableTotals } from '@/lib/table-totals'
import {
  densityFromRowHeight,
  mobileCardDetailFields,
  mobileCardTitleField,
  readMobileGridLayout,
  writeMobileGridLayout,
  type MobileGridLayout,
} from '@/lib/view-layout'
import {
  buildBulkEditCells,
  bulkConfirmTitle,
  bulkEditToastMessage,
  invertBulkEditCells,
  needsBulkConfirm,
  type BulkFieldPatch,
} from '@/lib/bulk-field-edit'

import { HistoryPanel } from '@/components/history-panel'
import { BulkActionBar } from '@/components/grid/bulk-action-bar'
import { NewRecordPanel } from '@/components/grid/new-record-panel'
import { OrderDeliveryPanel } from '@/components/runtime/order-delivery-panel'
import { InventoryBalancePanel, OrderStockPanel } from '@/components/runtime/order-stock-panel'
import { CustomerHistoryPanel } from '@/components/runtime/customer-history-panel'
import { TemplateNotice } from '@/components/template-notice'
import type { LoadedTable } from '@/lib/queries'
import { NO_RECORD_PANELS, type TableRecordPanels } from '@/lib/table-record-panels'
import { useTable } from '@/lib/table-store'
import { useLiveTable } from '@/lib/use-live-table'
import { cellText } from '@/lib/table-export'
import { CELL_CONFLICT } from '@/lib/cell-conflict'
import { FieldEditor } from './fields/field-editor'
import { TableSwitcher } from './table-switcher'
import { DataGrid } from './grid/data-grid'
import { CalendarView } from './views/calendar-view'
import { GalleryView } from './views/gallery-view'
import { KanbanView } from './views/kanban-view'
import { ViewBar } from './views/view-bar'
import { MobileRowCards } from './views/mobile-row-cards'
import { TableRecordsEditor } from './table-records-editor'
import { TableFieldsDialog } from './table-fields-dialog'
import { Button, Modal, Segmented, ToastProvider, ruPlural, useToast } from '@/components/ui'
import workspaceCss from '@/components/apps-workspace.module.css'
import gridCss from '@/components/grid/spreadsheet-grid.module.css'
import { loadTablePageAction, saveTableRowsAction } from '@/app/table-editor-actions'
import { draftIsEmpty, groupEditorCells, parseEditorValue, snapshotDeletedRow, type EditorCell, type EditorLeaveGuard, type EditorResult, type EditorRowWrite, type GridBookmark } from '@/lib/table-editor-values'
import { useUnsaved } from '@/lib/unsaved'
import type { TableRow } from '@/lib/table-store'
import { rememberTableEditorMode, rememberedTableEditorMode, tableEditorMode } from '@/lib/table-editor-mode'
import type { WorkspacePerson } from '@/lib/workspace-people'

const SAVE_DELAY_MS = 600
const loadedEditorRows = (table: LoadedTable) => table.editorPinnedRow && !table.rows.some(row => row.id === table.editorPinnedRow!.id) ? [...table.rows, table.editorPinnedRow] : table.rows

export function TableScreen(props: { table: LoadedTable; member: { role: string }; initialRowId?: string | null; initialMode?: 'grid' | 'records'; viewOnly?: boolean; recordPanels?: TableRecordPanels;limitedAccess?:boolean; people?: WorkspacePerson[]; viewer?: { id: string; email: string } | null }) {
  return <ToastProvider><TableScreenBody {...props} /></ToastProvider>
}

function TableScreenBody({ table: initialTable, member, initialRowId = null, initialMode = 'records', viewOnly = false, recordPanels = NO_RECORD_PANELS,limitedAccess=false, people = [], viewer = null }: { table: LoadedTable; member: { role: string }; initialRowId?: string | null; initialMode?: 'grid' | 'records'; viewOnly?: boolean; recordPanels?: TableRecordPanels;limitedAccess?:boolean; people?: WorkspacePerson[]; viewer?: { id: string; email: string } | null }) {
  const toast = useToast()
  const [table, setTable] = useState(initialTable)
  const [pageOffset, setPageOffset] = useState(initialTable.editorPage?.offset ?? 0)
  const [pageLoading, setPageLoading] = useState(false)
  const [pageFailure, setPageFailure] = useState(false)
  const [pageRetry, setPageRetry] = useState(0)
  const readOnly = member.role === 'viewer' || viewOnly

  const store = useTable({
    id: table.id,
    name: table.name,
    fields: table.fields,
    rows: loadedEditorRows(table).map((row) => ({ id: row.id, position: row.position, data: row.data, version: row.version })),
  })

  const [views, setViews] = useState<View[]>(table.views)
  const [committedViews, setCommittedViews] = useState<View[]>(table.views)
  const [activeViewId, setActiveViewId] = useState(table.editorPage?.viewId ?? table.views[0]?.id ?? '')
  const [search, setSearch] = useState(table.editorPage?.search ?? '')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [keepVisible, setKeepVisible] = useState<string[]>([])
  const [openRowId, setOpenRowId] = useState<string | null>(null)
  const [selectedRowId, setSelectedRowId] = useState<string | null>(initialRowId)
  const [mode, setMode] = useState(initialMode)
  const [recordDirty, setRecordDirty] = useState(false)
  const recordDirtyRef = useRef(false)
  recordDirtyRef.current = recordDirty
  const recordLeaveGuard = useRef<(() => Promise<boolean>) | null>(null)
  const registerRecordGuard = useCallback((guard: (() => Promise<boolean>) | null) => { recordLeaveGuard.current = guard }, [])
  const [error, setError] = useState<string | null>(null)
  const [editingField, setEditingField] = useState<Field | null | 'new'>(null)
  const [fieldCreateHint, setFieldCreateHint] = useState<string | null>(null)
  const [focusFieldId, setFocusFieldId] = useState<string | null>(null)
  const fieldIdsBeforeCreate = useRef<string[]>([])
  const pendingFocusNewField = useRef(false)
  const [pending, startTransition] = useTransition()
  const router = useRouter()
  const query = useSearchParams().toString()
  const setupReturn = new URLSearchParams(query).get('setup')
  const returnToSetup = setupReturn?.startsWith('/setup?') ? setupReturn : null
  const [newGridRowId, setNewGridRowId] = useState<string | null>(null)
  const [draftRow,setDraftRow] = useState<TableRow|null>(null)
  const draftRowRef=useRef(draftRow);draftRowRef.current=draftRow
  const [draftEdits,setDraftEdits]=useState<EditorCell[]>([])
  const draftEditsRef=useRef<EditorCell[]>([])
  const [draftError,setDraftError]=useState<Exclude<EditorResult,{ok:true}>|null>(null)
  const draftFailure=useRef<string|null>(null)
  const [savingDraft,setSavingDraft]=useState(false)
  const draftSavingRef=useRef(false)
  const [creatingRecord,setCreatingRecord]=useState(false)
  const [checkedRowIds,setCheckedRowIds]=useState<Set<string>>(()=>new Set())
  const [bulkConfirm,setBulkConfirm]=useState<null | { title: string; run: () => void }>(null)
  const [savingRecord,setSavingRecord]=useState(false)
  const deleteUndoRef=useRef<(() => void | Promise<void>) | null>(null)
  const bulkUndoRef=useRef<(() => void | Promise<void>) | null>(null)
  const [fieldsOpen,setFieldsOpen]=useState(false)
  const [helpOpen,setHelpOpen]=useState(false)
  const [desktopModeSwitch, setDesktopModeSwitch] = useState(false)
  const [narrowViewport, setNarrowViewport] = useState(false)
  const [mobileLayout, setMobileLayout] = useState<MobileGridLayout>('cards')
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(min-width: 768px)')
    const sync = () => {
      const wide = query.matches
      setDesktopModeSwitch(wide)
      setNarrowViewport(!wide)
    }
    sync()
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }, [])
  useEffect(() => {
    setMobileLayout(readMobileGridLayout(table.id))
  }, [table.id])
  const changeMobileLayout = useCallback((layout: MobileGridLayout) => {
    setMobileLayout(layout)
    writeMobileGridLayout(table.id, layout)
  }, [table.id])
  const [gridDirty,setGridDirty]=useState(false)
  const gridDirtyRef=useRef(false);gridDirtyRef.current=gridDirty
  const [editorSaving,setEditorSaving]=useState(false)
  const editorSavingRef=useRef(false);editorSavingRef.current=editorSaving
  const gridGuard=useRef<EditorLeaveGuard|null>(null)
  const registerGridGuard=useCallback((guard:EditorLeaveGuard|null)=>{gridGuard.current=guard},[])
  const bookmark=useRef<GridBookmark|undefined>(undefined)
  const rememberGrid=useCallback((value:GridBookmark)=>{bookmark.current=value},[])
  const [resetVersion,setResetVersion]=useState(0)
  const [leaveOpen,setLeaveOpen]=useState(false)
  const [leaveSaving,setLeaveSaving]=useState(false)
  const leaveRequest=useRef<{promise:Promise<boolean>;resolve:(allowed:boolean)=>void}|null>(null)
  const hasDraft=!!draftRow
  const draftHasContent=!!draftRow&&!draftIsEmpty(draftRow,store.table.fields)
  useUnsaved(`new-table-row:${table.id}`,draftHasContent||savingDraft)
  useEffect(() => {
    if (!recordDirty && !gridDirty && !draftHasContent) return
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const leave = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]')
      if (!link || link.hasAttribute('download') || link.target === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      event.preventDefault(); event.stopPropagation()
      void canLeaveRecord().then(allowed => { if (allowed) window.location.assign(link.href) })
    }
    window.addEventListener('beforeunload', unload)
    document.addEventListener('click', leave, true)
    return () => { window.removeEventListener('beforeunload', unload); document.removeEventListener('click', leave, true) }
  }, [recordDirty,gridDirty,draftHasContent])

  const canLeaveRecord = async () => {
    if(editorSavingRef.current||draftSavingRef.current){setError('Дождитесь окончания сохранения.');return false}
    // Empty quick-row drafts are discarded without a prompt — also clear the
    // in-cell editor dirty flag synchronously so mode switches are not blocked.
    if(draftRowRef.current&&draftIsEmpty(draftRowRef.current,store.table.fields)){
      discardDraft()
      gridDirtyRef.current=false
      setGridDirty(false)
    }
    if (!recordDirtyRef.current && !gridDirtyRef.current && !draftRowRef.current) return true
    if(leaveRequest.current)return leaveRequest.current.promise
    let resolve!:(allowed:boolean)=>void
    const promise=new Promise<boolean>(done=>{resolve=done})
    leaveRequest.current={promise,resolve};setLeaveOpen(true)
    return promise
  }
  const writeEditorQuery = (nextMode: 'grid' | 'records', id: string | null) => {
    const params = new URLSearchParams(window.location.search)
    params.set('mode', nextMode)
    if (table.editorPage) {
      params.set('p', String(Math.floor(pageOffset / table.editorPage.limit) + 1))
      params.set('view', activeViewId)
      if (search) params.set('q', search); else params.delete('q')
    }
    if (id) params.set('r', id)
    else params.delete('r')
    window.history.replaceState(null, '', `/t/${encodeURIComponent(table.id)}?${params}`)
  }
  const selectRecord = async (id: string | null) => {
    if (id === selectedRowId || await canLeaveRecord()) { setSelectedRowId(id); writeEditorQuery(mode, id) }
  }
  const changeMode = async (next: 'grid' | 'records') => {
    if (next === mode || !await canLeaveRecord()) return
    setMode(next)
    setOpenRowId(null)
    rememberTableEditorMode(next)
    writeEditorQuery(next, selectedRowId)
  }

  // Search-only navigation and browser history can reuse this Client Component.
  // Read the URL too, rather than treating initial props as permanent state.
  useEffect(() => {
    const params = new URLSearchParams(query)
    const nextMode = tableEditorMode(params.get('mode'), rememberedTableEditorMode(document.cookie) ?? initialMode)
    const requested = params.get('r')
    const nextRow = requested && (requested === selectedRowId || draftRowRef.current?.id === requested || store.table.rows.some(row => row.id === requested)) ? requested : null
    const nextSearch = table.editorPage ? (params.get('q') ?? '').slice(0, 500) : search
    const nextOffset = table.editorPage ? params.has('p') ? Math.floor(Math.max(1, Math.min(100_000, Number(params.get('p')) || 1)) - 1) * table.editorPage.limit : initialTable.editorPage?.offset ?? 0 : pageOffset
    const nextView = table.editorPage ? params.get('view') ?? initialTable.editorPage?.viewId ?? activeViewId : activeViewId
    if (nextMode === mode && nextRow === selectedRowId && nextSearch === search && nextOffset === pageOffset && nextView === activeViewId) return
    let live = true
    void canLeaveRecord().then(allowed => {
      if (!live) return
      if (!allowed) { writeEditorQuery(mode, selectedRowId); return }
      setMode(nextMode); setSelectedRowId(nextRow); setOpenRowId(null)
      setSearch(nextSearch); setPageOffset(nextOffset); setActiveViewId(nextView)
    })
    return () => { live = false }
    // Local changes write the URL in the same event; only a changed URL should replay navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query])

  const activeView = views.find((view) => view.id === activeViewId) ?? views[0]
  useEffect(() => {
    if (mode !== 'grid' || activeView?.type !== 'grid') return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '?' && !(event.shiftKey && event.key === '/')) return
      const target = event.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="textbox"], [role="combobox"], [role="searchbox"]')) return
      // Never open over record/create panels or other modals.
      if (helpOpen || historyOpen || fieldsOpen || leaveOpen || openRowId || creatingRecord || bulkConfirm) return
      if (document.querySelector('.fixed.inset-0.z-50, [role="dialog"][aria-modal="true"]')) return
      event.preventDefault()
      event.stopPropagation()
      setHelpOpen(true)
    }
    // Capture before the grid treats «?» / Shift+/ as type-to-edit.
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [mode, activeView?.type, helpOpen, historyOpen, fieldsOpen, leaveOpen, openRowId, creatingRecord, bulkConfirm])
  // Server page load only when filter/search/view/mode/offset change — not for
  // sorts, groupBy, columns, density (those apply instantly on the client).
  const pageQueryKey = JSON.stringify([mode, activeView?.id, activeView?.config.filter, search, pageOffset])
  const loadedKey = useRef(pageQueryKey)
  const lastRetry = useRef(0)
  const requestGeneration = useRef(0)
  const pagedTable = !!table.editorPage && table.editorPage.total > table.editorPage.limit
  useEffect(() => {
    setTable(initialTable)
    if (initialTable.editorPage) {
      const page = initialTable.editorPage
      setPageOffset(page.offset); setSearch(page.search); setActiveViewId(page.viewId)
      const view = initialTable.views.find(view => view.id === page.viewId)
      loadedKey.current = JSON.stringify([page.mode, view?.id, view?.config.filter, page.search, page.offset])
    }
  }, [initialTable])
  useEffect(() => {
    if (!table.editorPage || loadedKey.current === pageQueryKey && lastRetry.current === pageRetry) { setPageLoading(false); return }
    lastRetry.current = pageRetry
    const generation = ++requestGeneration.current
    setPageLoading(true); setPageFailure(false)
    const timer = setTimeout(() => {
      void loadTablePageAction(table.id, { mode, viewId: activeView?.id, config: activeView?.config, search, offset: pageOffset,
        ...(table.editorPage?.mode !== mode && selectedRowId ? { rowId: selectedRowId } : {}) }).then(result => {
        if (generation !== requestGeneration.current) return
        if (!result.ok) { setError(result.error); setPageFailure(true); return }
        const page = result.table.editorPage!
        loadedKey.current = JSON.stringify([mode, activeView?.id, activeView?.config.filter, search, page.offset])
        setTable(result.table); setPageOffset(page.offset); setKeepVisible([]); bookmark.current = undefined
        setResetVersion(version => version + 1)
        setSelectedRowId(current => loadedEditorRows(result.table).some(row => row.id === current) ? current : null)
        setOpenRowId(null); setError(null)
        const params = new URLSearchParams(window.location.search)
        params.set('mode', mode); params.set('p', String(page.offset / page.limit + 1)); params.set('view', page.viewId)
        if (search) params.set('q', search); else params.delete('q')
        if (!loadedEditorRows(result.table).some(row => row.id === params.get('r'))) params.delete('r')
        window.history.replaceState(null, '', `/t/${encodeURIComponent(table.id)}?${params}`)
      }).catch(() => { if (generation === requestGeneration.current) { setPageFailure(true); setError('Не удалось загрузить строки. Повторите попытку.') } })
        .finally(() => { if (generation === requestGeneration.current) setPageLoading(false) })
    }, 250)
    return () => { clearTimeout(timer); requestGeneration.current++ }
    // Selection does not load a page; it is only retained when switching modes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageQueryKey, pageRetry])
  const changeSearch = (value: string) => { void canLeaveRecord().then(allowed => { if (allowed) { setSearch(value.slice(0, 500)); setPageOffset(0) } }) }
  const changePage = (offset: number) => { void canLeaveRecord().then(allowed => { if (allowed) { setPageOffset(offset); setSelectedRowId(null) } }) }

  /*
   * Таблицу редактируют вдвоём: правка соседа приезжает сюда сама.
   * Пока человек печатает в ячейке, обновление ждёт — см. `use-live-table`.
   */
  useLiveTable(table.id)

  // Сервер перечитал таблицу — локальное состояние заменяется целиком.
  const { reset } = store
  useEffect(() => {
    reset({
      id: table.id,
      name: table.name,
      fields: table.fields,
      rows: loadedEditorRows(table).map((row) => ({ id: row.id, position: row.position, data: row.data, version: row.version, createdAt: row.createdAt })),
    })
    setViews(table.views)
    setCommittedViews(table.views)
  }, [table, reset])

  const run = useCallback((action: () => Promise<ActionResult>) => {
    startTransition(async () => {
      const result = await action()
      setError(result.ok ? null : result.error)
    })
  }, [])

  /**
   * Настройки представления сохраняются с задержкой: перетаскивание ползунка
   * фильтра не должно порождать запрос на каждое нажатие клавиши.
   * Без startTransition — иначе «Новая запись» disabled и «· сохранение…» в шапке.
   */
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current) }, [])

  const changeConfig = (config: View['config']) => { void canLeaveRecord().then(allowed => { if (allowed) applyConfig(config) }) }
  const applyConfig = (config: View['config']) => {
    if (!activeView) return
    setPageOffset(0)
    setViews((current) =>
      current.map((view) => (view.id === activeView.id ? ({ ...view, config } as View) : view)),
    )
  }
  const viewDirty = !!activeView && JSON.stringify(activeView.config) !== JSON.stringify(
    committedViews.find(view => view.id === activeView.id)?.config,
  )

  const saveActiveView = () => {
    if (readOnly || !activeView) return
    const config = activeView.config
    setCommittedViews(current => current.map(view => (view.id === activeView.id ? { ...view, config } as View : view)))
    void updateViewConfigAction(table.id, activeView.id, activeView.type, config).then(result => {
      setError(result.ok ? null : result.error)
    })
  }
  const resetActiveView = () => {
    if (!activeView) return
    const committed = committedViews.find(view => view.id === activeView.id)
    if (!committed) return
    setViews(current => current.map(view => (view.id === activeView.id ? { ...view, config: committed.config } as View : view)))
  }
  const saveViewAs = (name: string) => {
    if (readOnly || !activeView) return
    const snapshot = activeView.config
    const previousId = activeView.id
    startTransition(async () => {
      const result = await createViewAction(table.id, activeView.type, name, snapshot)
      if (!result.ok) return setError(result.error)
      const created = {
        id: result.viewId,
        tableId: table.id,
        name,
        type: activeView.type,
        systemKey: null,
        config: snapshot,
        position: positionBetween(views[views.length - 1]?.position ?? null, null),
      } as View
      // Leave the implicit «Все» on its committed config; the new tab keeps the dirty one.
      setViews(current => [
        ...current.map(view => {
          if (view.id !== previousId) return view
          const committed = committedViews.find(item => item.id === previousId)
          return committed ? ({ ...view, config: committed.config } as View) : view
        }),
        created,
      ])
      setCommittedViews(current => [...current, created])
      setActiveViewId(created.id)
    })
  }

  const renameView = (id: string, name: string) => {
    if (readOnly) return
    setViews(current => current.map(view => (view.id === id ? { ...view, name } : view)))
    setCommittedViews(current => current.map(view => (view.id === id ? { ...view, name } : view)))
    if (saveTimer.current) clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      run(() => renameViewAction(table.id, id, name))
    }, SAVE_DELAY_MS)
  }

  const removeView = (id: string) => {
    if (readOnly) return
    const target = views.find(view => view.id === id)
    // Keep the first (implicit «Все») view — tabs only exist once a custom view is saved.
    if (!target || views[0]?.id === id) return
    startTransition(async () => {
      const result = await deleteViewAction(table.id, id)
      if (!result.ok) return setError(result.error)
      const remaining = views.filter(view => view.id !== id)
      setViews(remaining)
      setCommittedViews(current => current.filter(view => view.id !== id))
      if (activeViewId === id) setActiveViewId(remaining[0]?.id ?? '')
    })
  }

  /**
   * Правка ячейки.
   *
   * Вместе со значением уходит основание — то, что человек видел перед
   * правкой. Если в базе уже другое, сервер откажет: чужую работу
   * не перезаписываем молча. Тогда возвращаем экран к серверному состоянию,
   * чтобы человек увидел свежее значение, а не своё отклонённое.
   */
  const stageCells=(cells:EditorCell[])=>{
    const next=new Map(draftEditsRef.current.map(cell=>[`${cell.rowId}:${cell.fieldId}`,cell]))
    for(const cell of cells){const key=`${cell.rowId}:${cell.fieldId}`;const previous=next.get(key);next.set(key,{...cell,base:previous?previous.base:cell.base})}
    draftEditsRef.current=[...next.values()];setDraftEdits(draftEditsRef.current)
  }
  const setCell = async (rowId: string, fieldId: string, value: unknown, base?: unknown):Promise<EditorResult> => {
    if (readOnly) return {ok:false,error:'Таблица открыта только для просмотра.'}
    const field=store.table.fields.find(field=>field.id===fieldId)
    if(!field)return {ok:false,error:'Поле не найдено.'}
    let parsed:unknown
    try{parsed=parseEditorValue(field,value)}catch(cause){return {ok:false,error:cause instanceof Error?cause.message:'Проверьте значение.'}}
    if(draftRowRef.current){
      if(rowId===draftRowRef.current.id){const next={...draftRowRef.current,data:{...draftRowRef.current.data,[fieldId]:parsed}};draftRowRef.current=next;setDraftRow(next);setDraftError(null)}
      else stageCells([{rowId,fieldId,value:parsed,base:base!==undefined?base:store.table.rows.find(row=>row.id===rowId)?.data[fieldId]??null}])
      return {ok:true}
    }
    const result=await saveTableRowsAction(table.id,[{id:rowId,data:{[fieldId]:parsed},base:{[fieldId]:base!==undefined?base:store.table.rows.find(row=>row.id===rowId)?.data[fieldId]??null}}]).catch(()=>({ok:false as const,error:'Не удалось сохранить ячейку. Повторите попытку.'}))
    if(result.ok){store.setCell(rowId,fieldId,parsed);setError(null)}else if(mode!=='grid'||activeView?.type!=='grid')setError(result.error)
    return result
  }
  const setRange=async(cells:EditorCell[],creates?:EditorRowWrite[]):Promise<EditorResult>=>{
    if(readOnly)return {ok:false,error:'Таблица открыта только для просмотра.'}
    if(draftRowRef.current){
      const draft=draftRowRef.current
      const own=cells.filter(cell=>cell.rowId===draft.id)
      stageCells(cells.filter(cell=>cell.rowId!==draft.id))
      if(own.length){const next={...draft,data:{...draft.data,...Object.fromEntries(own.map(cell=>[cell.fieldId,cell.value]))}};draftRowRef.current=next;setDraftRow(next)}
      setDraftError(null);return {ok:true}
    }
    const createWrites=(creates??[]).filter(write=>write.create)
    const writes=groupEditorCells(cells,createWrites.map(write=>({id:write.id,afterRowId:write.afterRowId,data:write.data})))
    const result=await saveTableRowsAction(table.id,writes)
    if(result.ok){
      const createdIds:string[]=[]
      for(const write of writes){
        if(write.create){store.addRow(write.afterRowId,write.id);createdIds.push(write.id)}
        for(const [fieldId,value] of Object.entries(write.data))store.setCell(write.id,fieldId,value)
      }
      if(createdIds.length)setKeepVisible(current=>[...current,...createdIds])
      setError(null);router.refresh()
    }
    return result
  }

  const saveRecordCell = async (rowId: string, fieldId: string, value: unknown, base: unknown): Promise<ActionResult> => {
    if (readOnly) return { ok: false, error: 'Таблица открыта только для просмотра.' }
    const result = await setCellAction(table.id, rowId, fieldId, value, base)
    if (result.ok) { store.setCell(rowId, fieldId, value); setError(null) }
    else {
      const error = result.error === CELL_CONFLICT ? 'Это поле изменил другой сотрудник. Ваш ввод остался в форме. Верните сохранённое значение, чтобы увидеть его правку и продолжить.' : result.error
      setError(error); router.refresh()
      return { ok: false, error }
    }
    return result
  }

  /*
   * Новая строка почти никогда не подходит под фильтр представления: она
   * пустая. Раньше она создавалась и тут же исчезала — счётчик рос, а вписать
   * в неё было нечего. Теперь строка, созданная в этом сеансе, остаётся видимой,
   * пока человек не перезагрузит страницу.
   */
  const addRow = async (_afterRowId?: string) => {
    if (readOnly || draftRowRef.current || !await canLeaveRecord()) return
    if(mode==='grid'&&activeView?.type!=='grid'){
      const grid=views.find(view=>view.type==='grid')
      if(grid)setActiveViewId(grid.id)
      else setMode('records')
    }
    const rowId = newId('row')
    const { draftDefaultsFromView } = await import('@tableapp/schema')
    const data = activeView
      ? draftDefaultsFromView(store.table.fields, activeView.config, viewer)
      : Object.fromEntries(store.table.fields.filter(field=>field.type==='checkbox').map(field=>[field.id,false]))
    const row:TableRow={id:rowId,position:positionBetween(table.editorPage?.lastPosition??store.table.rows.at(-1)?.position??null,null),data}
    draftRowRef.current=row;setDraftRow(row);setDraftError(null)
    setNewGridRowId(rowId)
    setSelectedRowId(rowId);writeEditorQuery(mode,rowId)
  }

  const addRecord = async () => {
    await addRow()
  }

  const discardDraft=()=>{
    const previous=draftRowRef.current
    gridGuard.current?.discard();draftRowRef.current=null;setDraftRow(null);draftEditsRef.current=[];setDraftEdits([]);setDraftError(null);setError(null);setNewGridRowId(null)
    if(previous&&selectedRowId===previous.id){const next=store.table.rows[0]?.id??null;setSelectedRowId(next);writeEditorQuery(mode,next)}
  }
  const saveDraft=async(override?:Record<string,unknown>):Promise<boolean>=>{
    const draft=draftRowRef.current
    if(readOnly||!draft||draftSavingRef.current)return false
    draftSavingRef.current=true;setSavingDraft(true);setDraftError(null);draftFailure.current=null
    const data={...draft.data,...override}
    const writable=Object.fromEntries(Object.entries(data).filter(([id])=>{const field=store.table.fields.find(field=>field.id===id);return field&&!isComputed(field.type)}))
    try{
      const result=await saveTableRowsAction(table.id,[...groupEditorCells(draftEditsRef.current),{id:draft.id,create:true,data:writable}])
      if(!result.ok){setDraftError({...result,rowId:result.rowId??draft.id});draftFailure.current=result.error;return false}
      for(const cell of draftEditsRef.current)store.setCell(cell.rowId,cell.fieldId,cell.value)
      store.addRow(undefined,draft.id);for(const [id,value]of Object.entries(writable))store.setCell(draft.id,id,value)
      draftRowRef.current=null;setDraftRow(null);draftEditsRef.current=[];setDraftEdits([]);setNewGridRowId(null);setError(null);setKeepVisible(current=>[...current,draft.id]);router.refresh();return true
    }catch{draftFailure.current='Не удалось сохранить строку. Введённое осталось на экране.';setDraftError({ok:false,error:draftFailure.current,rowId:draft.id});return false}
    finally{draftSavingRef.current=false;setSavingDraft(false)}
  }
  const saveRecordRow=async(rowId:string,data:Record<string,unknown>,base:Record<string,unknown>):Promise<ActionResult>=>{
    if(draftRowRef.current?.id===rowId){const ok=await saveDraft(data);return ok?{ok:true}:{ok:false,error:draftFailure.current??'Строка не сохранена. Проверьте поля и повторите попытку.'}}
    if(readOnly)return {ok:false,error:'Таблица открыта только для просмотра.'}
    const result=await saveTableRowsAction(table.id,[{id:rowId,data,base}])
    if(result.ok){for(const [id,value]of Object.entries(data))store.setCell(rowId,id,value);setError(null);router.refresh()}
    return result
  }
  const saveGridDraft=async()=>{if(gridGuard.current&&!await gridGuard.current.save())return false;return saveDraft()}
  const finishLeave=(allowed:boolean)=>{leaveRequest.current?.resolve(allowed);leaveRequest.current=null;setLeaveOpen(false)}
  const saveAndLeave=async()=>{
    setLeaveSaving(true)
    try{
      if(mode==='grid'&&gridGuard.current&&!await gridGuard.current.save()){finishLeave(false);return}
      if(mode==='records'&&recordLeaveGuard.current&&!await recordLeaveGuard.current()){finishLeave(false);return}
      if(draftRowRef.current){
        if(draftIsEmpty(draftRowRef.current,store.table.fields))discardDraft()
        else if(!await saveDraft()){finishLeave(false);return}
      }
      finishLeave(true)
    }finally{setLeaveSaving(false)}
  }

  const undoDelete=useRef<() => void | Promise<void>>(async()=>{})
  undoDelete.current=async()=>{await deleteUndoRef.current?.()}

  const deleteRows = (rowIds: string[], options?: { silent?: boolean }) => {
    if (readOnly || !rowIds.length) return
    const snaps = rowIds
      .map(id => snapshotDeletedRow(store.table.rows, id))
      .filter((snap): snap is NonNullable<typeof snap> => !!snap)
    if (!snaps.length) return
    for (const snap of snaps) store.deleteRow(snap.id)
    setCheckedRowIds(current => {
      const next = new Set(current)
      for (const snap of snaps) next.delete(snap.id)
      return next
    })
    startTransition(async () => {
      for (const snap of snaps) {
        const result = await deleteRowAction(table.id, snap.id, snap.version)
        if (!result.ok) {
          for (const item of snaps) {
            store.addRow(item.afterRowId, item.id)
            for (const [fieldId, value] of Object.entries(item.data)) store.setCell(item.id, fieldId, value)
          }
          setError(result.error)
          return
        }
      }
      setError(null)
      if (options?.silent) return
      const undo = async () => {
        for (const snap of [...snaps].reverse()) {
          const restored = await restoreRowAction(table.id, snap.id, snap.data, snap.position)
          if (!restored.ok) { setError(restored.error); return }
          store.addRow(snap.afterRowId, snap.id)
          for (const [fieldId, value] of Object.entries(snap.data)) store.setCell(snap.id, fieldId, value)
        }
        deleteUndoRef.current = null
        toast.push(snaps.length === 1 ? 'Строка восстановлена' : 'Строки восстановлены', 'ok')
        router.refresh()
      }
      deleteUndoRef.current = undo
      const message = snaps.length === 1
        ? 'Запись удалена'
        : `Удалено ${snaps.length} ${ruPlural(snaps.length, 'запись', 'записи', 'записей')}`
      toast.push(message, 'ok', { label: 'Отменить', run: () => { void undo() } }, 5000)
    })
  }
  const deleteRow = (rowId: string, options?: { silent?: boolean }) => deleteRows([rowId], options)

  const runBulkChange = (run: () => void) => {
    const count = checkedRowIds.size
    if (needsBulkConfirm(count)) {
      setBulkConfirm({ title: bulkConfirmTitle(count), run })
      return
    }
    run()
  }

  const bulkApplyPatches = (patches: BulkFieldPatch[]) => {
    if (readOnly || !checkedRowIds.size || !patches.length) return
    const ids = [...checkedRowIds]
    const fieldsById = new Map(store.table.fields.map(field => [field.id, field]))
    const built = buildBulkEditCells(
      store.table.rows.map(row => ({ id: row.id, data: row.data })),
      ids,
      fieldsById,
      patches,
    )
    if (built.error) { setError(built.error); return }
    if (!built.cells.length) return
    const snapshot = built.cells
    void setRange(snapshot).then(result => {
      if (!result.ok) { setError(result.error); return }
      const undo = async () => {
        const restored = await setRange(invertBulkEditCells(snapshot))
        if (!restored.ok) { setError(restored.error); return }
        bulkUndoRef.current = null
        toast.push('Изменения отменены', 'ok')
      }
      bulkUndoRef.current = undo
      toast.push(bulkEditToastMessage(ids.length), 'ok', { label: 'Отменить', run: () => { void undo() } }, 5000)
    })
  }

  const bulkSetField = (field: Field, value: unknown) => {
    runBulkChange(() => bulkApplyPatches([{ fieldId: field.id, value }]))
  }

  const saveNewRecord=async(data:Record<string,unknown>):Promise<boolean>=>{
    if(readOnly)return false
    setSavingRecord(true)
    try{
      const rowId=newId('row')
      const writable:Record<string,unknown>={}
      for(const field of store.table.fields){
        if(isComputed(field.type))continue
        if(!(field.id in data))continue
        try{writable[field.id]=parseEditorValue(field,data[field.id])}
        catch(cause){setError(cause instanceof Error?cause.message:'Проверьте значение.');return false}
      }
      const result=await saveTableRowsAction(table.id,[{id:rowId,create:true,data:writable}])
      if(!result.ok){setError(result.error);return false}
      store.addRow(undefined,rowId)
      for(const [id,value] of Object.entries(writable))store.setCell(rowId,id,value)
      setKeepVisible(current=>[...current,rowId])
      setCreatingRecord(false);setError(null);setSelectedRowId(rowId);writeEditorQuery(mode,rowId);router.refresh()
      return true
    }catch{setError('Не удалось сохранить запись.');return false}
    finally{setSavingRecord(false)}
  }

  const openCreatePanel=()=>{
    if(draftRowRef.current&&draftIsEmpty(draftRowRef.current,store.table.fields))discardDraft()
    setOpenRowId(null)
    setCreatingRecord(true)
  }

  const openEditPanel=(rowId:string)=>{
    void canLeaveRecord().then(allowed=>{
      if(!allowed)return
      selectGridRow(rowId)
      setCreatingRecord(false)
      setOpenRowId(rowId)
    })
  }

  const saveEditedRecord=async(data:Record<string,unknown>):Promise<boolean>=>{
    if(!openRowId||readOnly)return false
    setSavingRecord(true)
    try{
      const row=store.table.rows.find(item=>item.id===openRowId)
      if(!row)return false
      const writable:Record<string,unknown>={}
      for(const field of store.table.fields){
        if(isComputed(field.type))continue
        if(!(field.id in data))continue
        try{writable[field.id]=parseEditorValue(field,data[field.id])}
        catch(cause){setError(cause instanceof Error?cause.message:'Проверьте значение.');return false}
      }
      const result=await saveRecordRow(openRowId,writable,row.data)
      if(!result.ok){setError(result.error);return false}
      setOpenRowId(null);setError(null)
      return true
    }catch{setError('Не удалось сохранить запись.');return false}
    finally{setSavingRecord(false)}
  }

  const renameField = (fieldId: string, name: string) => {
    if (readOnly) return
    store.renameField(fieldId, name)
    run(() => renameFieldAction(table.id, fieldId, name))
  }

  const titleField =
    store.fieldIndex.get(table.primaryFieldId ?? '') ?? store.table.fields[0]

  const shownFields = useMemo(
    () => (activeView ? visibleFields(store.table.fields, activeView.config) : store.table.fields),
    [store.table.fields, activeView],
  )

  const applied = useMemo(
    () =>
      activeView
        ? applyView(store.table.rows, store.table.fields, activeView.config, search, viewer)
        : { rows: store.table.rows, groups: [{ key: '', value: null, rows: store.table.rows }], isGrouped: false, hiddenCount: 0 },
    [store.table.rows, store.table.fields, activeView, search, viewer],
  )

  /*
   * Выгружаем ровно то, что человек видит: представление задаёт отбор,
   * сортировку и набор колонок, строка поиска едет отдельно — её он набрал
   * и никуда не сохранял.
   *
   * Собирает файл сервер, хотя строки уже здесь. Книгу Excel иначе не сделать:
   * библиотека тянет узловые модули и в браузерной сборке оборачивается
   * полифилами ради одной кнопки. А собирать один формат тут, другой там —
   * верный способ получить два файла с разным содержимым.
   */
  const exportHref = (format: 'csv' | 'xlsx') => {
    const params = new URLSearchParams({ format })
    if (activeView) params.set('view', activeView.id)
    if (search.trim()) params.set('q', search)
    return `/t/${store.table.id}/export?${params.toString()}`
  }

  /*
   * Прикреплённые строки возвращаются в список, даже если фильтр их прячет.
   * При группировке этого не делаем: строке некуда встать — её значение
   * не относится ни к одной группе, и она выглядела бы потерянной.
   */
  const shown = useMemo(() => {
    if (applied.isGrouped || keepVisible.length === 0) return applied

    const inView = new Set(applied.rows.map((row) => row.id))
    const extra = store.table.rows.filter((row) => keepVisible.includes(row.id) && !inView.has(row.id))
    if (extra.length === 0) return applied

    const rows = [...applied.rows, ...extra].sort((a, b) => (a.position < b.position ? -1 : 1))
    return { ...applied, rows, groups: [{ key: '', value: null, rows }] }
  }, [applied, keepVisible, store.table.rows])

  const hiddenByFilter = shown.rows.length - applied.rows.length

  const recordRows = useMemo(() => {
    // Same view filters/search as the grid so tabs «Мои» / «Неоплаченные» stay in sync.
    const rows = applied.rows
    if (draftRow && !rows.some(row => row.id === draftRow.id)) return [...rows, draftRow]
    return rows
  }, [applied.rows, draftRow])

  useEffect(() => {
    if (mode !== 'records' || selectedRowId || !recordRows.length) return
    if (typeof window.matchMedia !== 'function') return
    if (!window.matchMedia('(min-width: 1024px)').matches) return
    void selectRecord(recordRows[0]!.id)
  }, [mode, selectedRowId, recordRows, selectRecord])

  useEffect(() => {
    if (!pendingFocusNewField.current) return
    const previous = new Set(fieldIdsBeforeCreate.current)
    const created = store.table.fields.find(field => !previous.has(field.id))
    if (!created) return
    pendingFocusNewField.current = false
    setFocusFieldId(created.id)
  }, [store.table.fields])
  const gridGroups=useMemo(()=>shown.groups.map(group=>({...group,rows:group.rows.map(row=>{
    const edits=draftEdits.filter(cell=>cell.rowId===row.id)
    return edits.length?{...row,data:{...row.data,...Object.fromEntries(edits.map(cell=>[cell.fieldId,cell.value]))}}:row
  })})),[shown.groups,draftEdits])
  const selectGridRow=(id:string)=>{setSelectedRowId(id);writeEditorQuery('grid',id)}
  const addTools=!readOnly?(draftHasContent?<div className="flex flex-wrap gap-2"><Button size="sm" disabled={savingDraft} onClick={()=>void saveGridDraft()}>{savingDraft?'Сохраняем…':'Сохранить строку'}</Button><Button variant="secondary" size="sm" disabled={savingDraft} onClick={discardDraft}>Отменить</Button></div>:mode==='records'?<Button size="sm" disabled={pending||pageFailure} onClick={()=>void addRecord()}>Добавить запись</Button>:<Button size="sm" disabled={pending||pageFailure||creatingRecord} onClick={openCreatePanel}>Новая запись</Button>):null

  const groupField = activeView?.config.groupBy[0]
    ? store.fieldIndex.get(activeView.config.groupBy[0].fieldId)
    : undefined

  const rowActions = (row: (typeof store.table.rows)[number]) => readOnly || limitedAccess ? undefined : <>
    {recordPanels.orderStock ? <OrderStockPanel key={`stock:${table.id}:${row.id}`} tableId={table.id} rowId={row.id} version={row.version ?? 0} business /> : null}
    {recordPanels.inventoryBalance ? <InventoryBalancePanel key={`balance:${table.id}:${row.id}`} tableId={table.id} rowId={row.id} version={row.version ?? 0} business /> : null}
    {recordPanels.delivery ? <OrderDeliveryPanel key={`${table.id}:${row.id}`} tableId={table.id} rowId={row.id} version={row.version ?? 0} business /> : null}
    {recordPanels.customerHistory ? <CustomerHistoryPanel key={`history:${table.id}:${row.id}`} tableId={table.id} rowId={row.id} business /> : null}
  </>

  if (!activeView) {
    return (
      <main className="mx-auto w-full max-w-[1500px] px-5 py-6 sm:px-6">
        <p className="text-sm text-[var(--color-ink-muted)]">У таблицы нет ни одного представления.</p>
      </main>
    )
  }

  const actionsMenu = (
    <TableActionsMenu iconOnly>
      <Button href={`/tables/${table.id}`} variant="ghost" size="sm">Сведения и связи</Button>
      <TableSwitcher tables={table.workspaceTables} activeTableId={table.id} onError={setError} compact canCreate={!readOnly&&!recordDirty&&!gridDirty&&!draftHasContent}/>
      {!readOnly&&!limitedAccess ? <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            if (!await canLeaveRecord()) return
            router.push(`/apps/new?table=${encodeURIComponent(table.id)}`)
          })
        }
      >
        Создать приложение
      </Button> : null}
      {!limitedAccess ? <Button href="/apps" variant="ghost" size="sm">Приложения</Button> : null}
      {!readOnly&&!limitedAccess ? <Button href={`/import?table=${encodeURIComponent(table.id)}`} variant="ghost" size="sm">Импорт</Button> : null}
      <Button type="button" variant="ghost" size="sm" onClick={() => setHistoryOpen(true)}>История</Button>
      {mode === 'grid' && activeView.type === 'grid' ? (
        <Button type="button" variant="ghost" size="sm" className="whitespace-nowrap" onClick={() => setHelpOpen(true)}>Горячие клавиши</Button>
      ) : null}
      <span className="flex items-center gap-1.5 px-2 py-1">
        <span className="text-xs text-[var(--color-ink-muted)]">Выгрузить</span>
        <a href={exportHref('xlsx')} download title="Книга Excel: с шапкой, шириной колонок и фильтром" className="rounded px-1.5 py-1 text-sm font-medium hover:bg-[var(--color-surface-muted)]">Excel</a>
        <a href={exportHref('csv')} download title="Файл CSV: открывается где угодно" className="rounded px-1.5 py-1 text-sm font-medium hover:bg-[var(--color-surface-muted)]">CSV</a>
      </span>
    </TableActionsMenu>
  )

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1400px] px-4 py-6 sm:px-6 sm:py-8">
      {returnToSetup ? <Link href={returnToSetup} className={`${workspaceCss.textLinkButton} mb-5`}>← Вернуться к подготовке приложения</Link> : null}

      {!readOnly&&!limitedAccess && table.templateId && table.sampleCount > 0 ? (
        <TemplateNotice tableId={table.id} sampleCount={table.sampleCount} />
      ) : null}

      <header className="mb-4 space-y-3">
        <div className="flex flex-nowrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight">{store.table.name}</h1>
            <p className="text-sm text-[var(--color-ink-muted)]">
              {(() => {
                const total = table.editorPage?.total ?? store.table.rows.length
                const shownCount = table.editorPage?.matched ?? (mode === 'records' ? recordRows.length : shown.rows.length)
                const filtered = activeView ? countFilters(activeView.config) > 0 || !!search.trim() : !!search.trim()
                if (filtered) return `Показано ${shownCount} из ${total}`
                return `${shownCount} ${ruPlural(shownCount, 'запись', 'записи', 'записей')}`
              })()}
            </p>
          </div>
          <div className="flex shrink-0 flex-nowrap items-center justify-end gap-3">
            {desktopModeSwitch ? (
              <div data-guide="table-mode">
                <Segmented
                  label="Способ работы с таблицей"
                  value={mode}
                  onValue={value => { if (!editorSaving && !savingDraft) void changeMode(value as 'grid' | 'records') }}
                  options={[
                    { value: 'grid', label: 'Таблицей', disabled: editorSaving || savingDraft },
                    { value: 'records', label: 'По записям', disabled: editorSaving || savingDraft },
                  ]}
                />
              </div>
            ) : null}
            {mode === 'grid' && activeView.type === 'grid' ? (
              <button type="button" className={`${workspaceCss.textLinkButton} whitespace-nowrap`} onClick={() => setHelpOpen(true)}>
                Как работать с таблицей
              </button>
            ) : null}
            {actionsMenu}
          </div>
        </div>
        {desktopModeSwitch ? null : (
          <div data-guide="table-mode" className="w-full">
            <Segmented
              label="Способ работы с таблицей"
              fullWidth
              value={mode}
              onValue={value => { if (!editorSaving && !savingDraft) void changeMode(value as 'grid' | 'records') }}
              options={[
                { value: 'grid', label: 'Таблицей', disabled: editorSaving || savingDraft },
                { value: 'records', label: 'По записям', disabled: editorSaving || savingDraft },
              ]}
            />
          </div>
        )}
      </header>

      {readOnly ? <p className="mb-4 text-sm text-ink-muted">Только просмотр{viewOnly && member.role !== 'viewer' ? <> · <Link href={`/t/${table.id}?mode=${mode}${selectedRowId ? `&r=${encodeURIComponent(selectedRowId)}` : ''}`} className="underline">Перейти к редактированию</Link></> : null}</p> : null}

      {pagedTable ? <nav aria-label="Страницы таблицы" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sand-200 bg-surface px-4 py-3">
        <p role="status" className="text-sm text-ink-soft">{pageLoading ? 'Загружаем строки…' : pageFailure ? 'Строки не загружены' : table.editorPage!.matched ? `${table.editorPage!.offset + 1}–${Math.min(table.editorPage!.offset + table.rows.length, table.editorPage!.matched)} из ${table.editorPage!.matched}` : 'Ничего не найдено'}{mode === 'grid' && applied.isGrouped ? <span className="mt-1 block text-xs">Группы в пределах этой страницы.</span> : null}</p>
        <div className="flex items-center gap-2">{pageFailure ? <Button type="button" variant="secondary" size="sm" onClick={() => setPageRetry(value => value + 1)}>Повторить загрузку</Button> : <><Button type="button" variant="secondary" size="sm" disabled={pageLoading || table.editorPage!.offset === 0} onClick={() => changePage(Math.max(0, table.editorPage!.offset - table.editorPage!.limit))}>Назад</Button><Button type="button" variant="secondary" size="sm" disabled={pageLoading || table.editorPage!.offset + table.editorPage!.limit >= table.editorPage!.matched} onClick={() => changePage(table.editorPage!.offset + table.editorPage!.limit)}>Далее</Button></>}</div>
      </nav> : pageFailure ? <div className="mb-3 flex flex-wrap items-center gap-3" role="status">
        <p className="text-sm text-ink-soft">Строки не загружены</p>
        <Button type="button" variant="secondary" size="sm" onClick={() => setPageRetry(value => value + 1)}>Повторить загрузку</Button>
      </div> : pageLoading ? <div className="mb-2 h-0.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--sc-border)_80%,transparent)]" role="status" aria-label="Загружаем строки">
        <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--sc-accent)]" />
      </div> : null}

      <ViewBar
        trailing={addTools}
        readOnly={readOnly}
        views={views}
        activeView={activeView}
        fields={store.table.fields}
        search={search}
        hiddenCount={applied.hiddenCount}
        viewDirty={viewDirty}
        showMobileLayout={mode === 'grid' && narrowViewport}
        mobileLayout={mobileLayout}
        onMobileLayout={changeMobileLayout}
        onSelectView={id=>{void canLeaveRecord().then(allowed=>{if(allowed){if(viewDirty)resetActiveView();setActiveViewId(id);setPageOffset(0)}})}}
        onSaveView={saveActiveView}
        onResetView={resetActiveView}
        onSaveViewAs={saveViewAs}
        onRenameView={renameView}
        onDeleteView={removeView}
        onConfigChange={changeConfig}
        onSearch={changeSearch}
        onOpenFields={() => setFieldsOpen(true)}
      />

      {error ? (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-800">
          {error}
        </p>
      ) : null}

      {mode === 'grid' && hiddenByFilter > 0 ? (
        <p className="mb-2 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span>
            Новых строк, не подходящих под фильтр представления: {hiddenByFilter}. Они видны, пока
            вы на этой странице — заполните поля, по которым идёт фильтр, и строки останутся.
          </span>
          <button
            type="button"
            onClick={() => setKeepVisible([])}
            className="rounded border border-amber-300 px-2 py-1 text-xs hover:bg-amber-100"
          >
            Скрыть их
          </button>
        </p>
      ) : null}

      <div inert={pageFailure || undefined} aria-busy={pageLoading || undefined} className={pageFailure ? 'pointer-events-none opacity-60' : undefined}>
      {mode === 'records' ? <TableRecordsEditor
        recordSummary={table.recordSummary}
        key={`records:${resetVersion}`}
        rows={recordRows}
        allRows={[...store.table.rows, ...(draftRow ? [draftRow] : [])]}
        fields={store.table.fields}
        titleField={titleField}
        selectedRowId={selectedRowId}
        relatedTitles={table.relatedTitles}
        readOnly={readOnly}
        adding={savingDraft}
        hideAdd
        newRowId={draftRow?.id}
        onCancelNew={discardDraft}
        onSelect={selectRecord}
        onAdd={() => { void addRecord() }}
        onSave={saveRecordCell}
        onSaveRow={saveRecordRow}
        onDirtyChange={setRecordDirty}
        onSavingChange={setEditorSaving}
        registerLeaveGuard={registerRecordGuard}
        actions={rowActions}
        people={people}
        tableName={table.name}
        focusFieldId={focusFieldId}
        onAddField={readOnly ? undefined : () => {
          fieldIdsBeforeCreate.current = store.table.fields.map(field => field.id)
          setFieldCreateHint('Поле появится у всех записей')
          setEditingField('new')
        }}
        onDelete={readOnly ? undefined : (rowId) => {
          const index = recordRows.findIndex(row => row.id === rowId)
          const next = recordRows[index + 1] ?? recordRows[index - 1] ?? null
          void canLeaveRecord().then(allowed => {
            if (!allowed) return
            deleteRow(rowId)
            void selectRecord(next?.id ?? null)
          })
        }}
      /> : null}

      {mode === 'grid' && activeView.type === 'grid' ? (
        <div data-guide="table-data" className="min-w-0">
        {narrowViewport && mobileLayout === 'cards' ? (
          <MobileRowCards
            rows={shown.rows}
            titleField={mobileCardTitleField(store.table.fields, activeView.config, table.primaryFieldId)}
            detailFields={mobileCardDetailFields(store.table.fields, activeView.config, table.primaryFieldId)}
            people={people}
            relatedTitles={table.relatedTitles}
            checkedRowIds={checkedRowIds}
            readOnly={readOnly}
            totalsLabel={tableTotals(shown.rows, shownFields)?.mobileLabel ?? null}
            onOpenRow={openEditPanel}
            onCheckedRowsChange={setCheckedRowIds}
          />
        ) : (
        <DataGrid
          key={`grid:${resetVersion}`}
          autoEditRowId={newGridRowId}
          rowOffset={table.editorPage?.offset ?? 0}
          readOnly={readOnly}
          selectedRowId={selectedRowId}
          onSelectRow={selectGridRow}
          fields={shownFields}
          groups={gridGroups}
          draftRow={draftRow}
          stagedCellCount={draftEdits.length}
          draftError={draftError}
          savingDraft={savingDraft}
          onSaveDraft={saveDraft}
          onCancelDraft={discardDraft}
          onBatchChange={setRange}
          bookmark={bookmark.current}
          onBookmarkChange={rememberGrid}
          onDirtyChange={setGridDirty}
          onSavingChange={setEditorSaving}
          registerLeaveGuard={registerGridGuard}
          isGrouped={shown.isGrouped}
          onOpenRow={openEditPanel}
          groupField={groupField}
          relatedTitles={table.relatedTitles}
          people={people}
          density={densityFromRowHeight(activeView.config.rowHeight)}
          onEditField={readOnly||limitedAccess ? undefined : (field) => setEditingField(field)}
          onAddField={readOnly||limitedAccess ? undefined : () => setEditingField('new')}
          onSetCell={setCell}
          onAddRow={addRow}
          onDeleteRow={deleteRow}
          onRenameField={renameField}
          onUndo={() => undoDelete.current()}
          hideHelpLink
          checkedRowIds={checkedRowIds}
          onCheckedRowsChange={setCheckedRowIds}
          fieldWidths={activeView.type === 'grid' ? activeView.config.fieldWidths : {}}
          onFieldWidthsChange={widths => {
            if (activeView.type !== 'grid') return
            changeConfig({ ...activeView.config, fieldWidths: widths })
          }}
          sorts={activeView.config.sorts}
          onColumnSort={(fieldId, direction) => {
            const sorts: Sort[] = [{ fieldId, direction }, ...activeView.config.sorts.filter(sort => sort.fieldId !== fieldId)]
            changeConfig({ ...activeView.config, sorts })
          }}
          onColumnFilter={field => {
            const op = operatorsFor(field.type)[0] ?? 'is_not_empty'
            const condition = { id: newId('filter'), fieldId: field.id, op, value: null }
            changeConfig({
              ...activeView.config,
              filter: {
                ...activeView.config.filter,
                conditions: [...activeView.config.filter.conditions, condition],
              },
            })
          }}
          onHideField={fieldId => {
            if (activeView.config.hiddenFieldIds.includes(fieldId)) return
            changeConfig({ ...activeView.config, hiddenFieldIds: [...activeView.config.hiddenFieldIds, fieldId] })
          }}
          onDeleteField={fieldId => {
            startTransition(async () => {
              const result = await deleteFieldAction(table.id, fieldId)
              if (!result.ok) { setError(result.error); return }
              setError(null)
              router.refresh()
            })
          }}
        />
        )}
        {!readOnly && checkedRowIds.size > 0 ? (
          <BulkActionBar
            count={checkedRowIds.size}
            matchedCount={
              activeView && (countFilters(activeView.config) > 0 || !!search.trim())
                ? (table.editorPage?.matched ?? applied.rows.length)
                : null
            }
            fields={shownFields}
            statusField={shownFields.find(field => field.type === 'single_select') ?? null}
            memberField={shownFields.find(field => field.type === 'member' || (field.type === 'email' && people.length > 0)) ?? null}
            people={people}
            relatedTitles={table.relatedTitles}
            onStatus={value => {
              const field = shownFields.find(item => item.type === 'single_select')
              if (field) bulkSetField(field, value)
            }}
            onAssign={value => {
              const field = shownFields.find(item => item.type === 'member' || (item.type === 'email' && people.length > 0))
              if (!field) return
              if (field.type === 'member') bulkSetField(field, value ? [value] : [])
              else {
                const person = people.find(item => item.id === value)
                bulkSetField(field, person ? person.email : null)
              }
            }}
            onApplyFields={patches => runBulkChange(() => bulkApplyPatches(patches))}
            onDelete={() => deleteRows([...checkedRowIds])}
            onClear={() => setCheckedRowIds(new Set())}
          />
        ) : null}
        <Modal
          title={bulkConfirm?.title ?? 'Изменить записи?'}
          description="Одно действие обновит все выбранные строки. Можно будет отменить из тоста."
          open={!!bulkConfirm}
          onClose={() => setBulkConfirm(null)}
          footer={(
            <>
              <Button type="button" variant="secondary" size="sm" onClick={() => setBulkConfirm(null)}>Отмена</Button>
              <Button
                type="button"
                size="sm"
                data-autofocus
                onClick={() => {
                  const run = bulkConfirm?.run
                  setBulkConfirm(null)
                  run?.()
                }}
              >
                Изменить
              </Button>
            </>
          )}
        >
          <p className="m-0 text-sm text-[var(--color-ink-muted)]">Проверьте выбор перед применением.</p>
        </Modal>
        </div>
      ) : null}

      {mode === 'grid' && activeView.type === 'kanban' ? (
        <KanbanView
          readOnly={readOnly}
          view={activeView}
          fields={store.table.fields}
          shownFields={shownFields}
          rows={shown.rows}
          titleField={titleField}
          onConfigChange={changeConfig}
          onSetCell={setCell}
          onAddRow={() => addRow()}
        />
      ) : null}

      {mode === 'grid' && activeView.type === 'calendar' ? (
        <CalendarView
          readOnly={readOnly}
          view={activeView}
          fields={store.table.fields}
          rows={shown.rows}
          titleField={titleField}
          onConfigChange={changeConfig}
        />
      ) : null}

      {mode === 'grid' && activeView.type === 'gallery' ? (
        <GalleryView
          readOnly={readOnly}
          view={activeView}
          fields={store.table.fields}
          shownFields={shownFields}
          rows={shown.rows}
          titleField={titleField}
          onConfigChange={changeConfig}
          onAddRow={() => addRow()}
          onOpenRow={openEditPanel}
        />
      ) : null}

      </div>
      {!readOnly && editingField ? (
        <FieldEditor
          tableId={table.id}
          field={editingField === 'new' ? null : editingField}
          fields={store.table.fields}
          workspaceTables={table.workspaceTables}
          createHint={editingField === 'new' ? fieldCreateHint ?? undefined : undefined}
          onClose={() => { setEditingField(null); setFieldCreateHint(null) }}
          onSaved={() => {
            pendingFocusNewField.current = !!fieldCreateHint
            setEditingField(null)
            setFieldCreateHint(null)
            // Состав полей меняет и производные значения строк, поэтому
            // проще перечитать таблицу целиком, чем чинить локальное состояние.
            router.refresh()
          }}
        />
      ) : null}

      {(() => {
        const editingRow = openRowId
          ? (shown.rows.find(row => row.id === openRowId) ?? store.table.rows.find(row => row.id === openRowId))
          : null
        const panelOpen = creatingRecord || !!editingRow
        return (
          <NewRecordPanel
            key={editingRow?.id ?? 'create'}
            open={panelOpen}
            mode={editingRow ? 'edit' : 'create'}
            initialData={editingRow?.data}
            fields={store.table.fields}
            people={people}
            relatedTitles={table.relatedTitles}
            saving={savingRecord}
            onSave={editingRow ? saveEditedRecord : saveNewRecord}
            onCancel={() => { setCreatingRecord(false); setOpenRowId(null) }}
            onDelete={editingRow && !readOnly ? () => {
              const id = editingRow.id
              setOpenRowId(null)
              deleteRow(id)
            } : undefined}
          />
        )
      })()}

      {historyOpen ? (
        <HistoryPanel
          tableId={table.id}
          fields={store.table.fields}
          titles={table.relatedTitles}
          onClose={() => setHistoryOpen(false)}
        />
      ) : null}
      <TableFieldsDialog
        open={fieldsOpen}
        fields={store.table.fields}
        readOnly={readOnly||limitedAccess}
        hiddenFieldIds={activeView.config.hiddenFieldIds}
        onHiddenChange={hiddenFieldIds => changeConfig({ ...activeView.config, hiddenFieldIds })}
        onClose={()=>setFieldsOpen(false)}
        onEdit={setEditingField}
        onAdd={()=>setEditingField('new')}
      />
      <Modal
        title="Сохранить изменения?"
        open={leaveOpen}
        onClose={() => { if (!leaveSaving) finishLeave(false) }}
        footer={(
          <>
            <Button type="button" variant="ghost" size="sm" disabled={leaveSaving} className="mr-auto text-[var(--sc-danger-text)]" onClick={() => { gridGuard.current?.discard(); discardDraft(); setResetVersion(value => value + 1); setRecordDirty(false); setGridDirty(false); finishLeave(true) }}>Не сохранять</Button>
            <Button type="button" variant="secondary" size="sm" disabled={leaveSaving} onClick={() => finishLeave(false)}>Остаться</Button>
            <Button type="button" size="sm" disabled={leaveSaving} onClick={() => void saveAndLeave()}>{leaveSaving ? 'Сохраняем…' : 'Сохранить и продолжить'}</Button>
          </>
        )}
      >
        <p className="text-sm leading-6 text-ink-soft">На экране остались несохранённые данные.</p>
      </Modal>

      <Modal
        title="Горячие клавиши"
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        size="lg"
        footer={<Button type="button" size="sm" className="whitespace-nowrap" onClick={() => setHelpOpen(false)}>Понятно</Button>}
      >
        <div className={gridCss.helpGroups}>
          <section className={gridCss.helpGroup}>
            <h3 className={gridCss.helpGroupTitle}>Навигация</h3>
            <dl className={gridCss.helpList}>
              <dt><kbd className={gridCss.kbd}>↑</kbd><kbd className={gridCss.kbd}>↓</kbd><kbd className={gridCss.kbd}>←</kbd><kbd className={gridCss.kbd}>→</kbd></dt>
              <dd>Переместить активную ячейку</dd>
              <dt><kbd className={gridCss.kbd}>Tab</kbd><kbd className={gridCss.kbd}>Shift</kbd><kbd className={gridCss.kbd}>Tab</kbd></dt>
              <dd>Вправо / влево с переносом строки</dd>
              <dt><kbd className={gridCss.kbd}>Home</kbd><kbd className={gridCss.kbd}>End</kbd></dt>
              <dd>К первому / последнему полю строки</dd>
              <dt><kbd className={gridCss.kbd}>Ctrl</kbd><kbd className={gridCss.kbd}>стрелки</kbd></dt>
              <dd>К краю таблицы</dd>
              <dt><kbd className={gridCss.kbd}>Shift</kbd><kbd className={gridCss.kbd}>Enter</kbd></dt>
              <dd>Открыть запись выделенной строки</dd>
              <dt><kbd className={gridCss.kbd}>?</kbd></dt>
              <dd>Открыть этот список</dd>
            </dl>
          </section>
          <section className={gridCss.helpGroup}>
            <h3 className={gridCss.helpGroupTitle}>Правка</h3>
            <dl className={gridCss.helpList}>
              <dt><kbd className={gridCss.kbd}>Enter</kbd><kbd className={gridCss.kbd}>F2</kbd></dt>
              <dd>Начать правку ячейки</dd>
              <dt><kbd className={gridCss.kbd}>а…я</kbd></dt>
              <dd>Заменить значение и начать ввод</dd>
              <dt><kbd className={gridCss.kbd}>Enter</kbd></dt>
              <dd>В редакторе: сохранить и на строку ниже</dd>
              <dt><kbd className={gridCss.kbd}>Esc</kbd></dt>
              <dd>Отменить правку или сузить выделение</dd>
              <dt><kbd className={gridCss.kbd}>Delete</kbd><kbd className={gridCss.kbd}>⌫</kbd></dt>
              <dd>Очистить ячейки (с отменой)</dd>
              <dt><kbd className={gridCss.kbd}>Ctrl</kbd><kbd className={gridCss.kbd}>Z</kbd></dt>
              <dd>Отменить последнюю правку</dd>
              <dt><kbd className={gridCss.kbd}>Space</kbd></dt>
              <dd>Переключить чекбокс</dd>
              <dt><kbd className={gridCss.kbd}>Ctrl</kbd><kbd className={gridCss.kbd}>Enter</kbd></dt>
              <dd>Сохранить новую строку</dd>
            </dl>
          </section>
          <section className={gridCss.helpGroup}>
            <h3 className={gridCss.helpGroupTitle}>Выделение и буфер</h3>
            <dl className={gridCss.helpList}>
              <dt><kbd className={gridCss.kbd}>Shift</kbd><kbd className={gridCss.kbd}>стрелки</kbd></dt>
              <dd>Выделить диапазон ячеек</dd>
              <dt><kbd className={gridCss.kbd}>Ctrl</kbd><kbd className={gridCss.kbd}>C</kbd><kbd className={gridCss.kbd}>V</kbd></dt>
              <dd>Скопировать или вставить диапазон (TSV)</dd>
              <dt><kbd className={gridCss.kbd}>Ctrl</kbd><kbd className={gridCss.kbd}>D</kbd></dt>
              <dd>Заполнить вниз из верхней ячейки</dd>
              <dt><span className={gridCss.kbd}>угол</span></dt>
              <dd>Тянуть за угол ячейки — копировать вниз</dd>
              <dt><kbd className={gridCss.kbd}>Shift</kbd><kbd className={gridCss.kbd}>клик</kbd></dt>
              <dd>Диапазон строк по чекбоксам в «#»</dd>
            </dl>
          </section>
        </div>
      </Modal>
    </main>
  )
}
