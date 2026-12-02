'use client'

import { Fragment, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { isComputed, type Field, type RowGroup, type Sort } from '@tableapp/schema'
import { IconCaretDown, IconCheck, IconMinus, IconPlus } from '@tabler/icons-react'
import { groupLabel } from '@/lib/apply-view'
import type { TableRow } from '@/lib/table-store'
import type { TitleIndex } from '@/lib/table-export'
import { clipboardText, draftIsEmpty, groupEditorCells, parseTsv, pasteCellErrorBanner, pasteRowsToast, planGridPaste, toTsv, EditorInputError, type EditorCell, type EditorResult, type EditorLeaveGuard, type EditorRowWrite, type GridBookmark, type GridPoint } from '@/lib/table-editor-values'
import { filledCellsToast, planFillDown } from '@/lib/grid-fill'
import { selectedCellsLabel, selectionCurrencyStats, selectionStatusCopyText, selectionStatusText } from '@/lib/grid-selection-summary'
import { groupCurrencySum, tableTotals } from '@/lib/table-totals'
import { nextRowSelection, selectAllRows, selectionState } from '@/lib/grid-row-selection'
import { useUnsaved } from '@/lib/unsaved'
import { Button, useToast } from '@/components/ui'
import type { WorkspacePerson } from '@/lib/workspace-people'
import { CellContent } from './cell-content'
import { CellEditor } from './cell-editor'
import { ColumnHeaderMenu, type ColumnHeaderActions } from './column-header-menu'
import styles from './spreadsheet-grid.module.css'
import { useVirtualRows } from '@/lib/use-virtual-rows'

type UndoEntry = { rowId: string; fieldId: string; previous: unknown; next: unknown }
type PasteUndo = { cells: EditorCell[]; createdIds: string[] }
type PasteSoftError = { rowId: string; fieldId: string; message: string; raw: string }

const MIN_COL = 60
const MAX_COL = 800
const emptySet: ReadonlySet<string> = new Set()

type Props = {
  autoEditRowId?: string | null; readOnly?: boolean; selectedRowId?: string | null
  rowOffset?: number
  onSelectRow?: (id: string) => void; fields: Field[]; groups: RowGroup<TableRow>[]; isGrouped: boolean; groupField?: Field
  relatedTitles?: TitleIndex; onEditField?: (field: Field) => void; onAddField?: () => void
  onSetCell: (rowId: string, fieldId: string, value: unknown, base?: unknown) => void | Promise<EditorResult | void>
  onBatchChange?: (cells: EditorCell[], creates?: EditorRowWrite[]) => Promise<EditorResult>
  onAddRow: (afterRowId?: string) => void; onDeleteRow: (id: string, options?: { silent?: boolean }) => void; onRenameField: (id: string, name: string) => void; onOpenRow?: (id: string) => void
  draftRow?: TableRow | null; draftError?: Exclude<EditorResult,{ok:true}> | null; savingDraft?: boolean
  stagedCellCount?:number
  onSaveDraft?: () => Promise<boolean>; onCancelDraft?: () => void
  bookmark?: GridBookmark; onBookmarkChange?: (bookmark: GridBookmark) => void
  onDirtyChange?: (dirty: boolean) => void; registerLeaveGuard?: (guard: EditorLeaveGuard | null) => void
  onSavingChange?: (saving:boolean)=>void
  /** Help lives in the page header; keep status strip without the bottom link. */
  hideHelpLink?: boolean
  people?: WorkspacePerson[]
  /** Shared undo for table-screen actions (delete restore). Grid Ctrl+Z prefers local undo first. */
  onUndo?: () => void | Promise<void>
  registerUndo?: (run: (() => void | Promise<void>) | null) => void
  /** Multi-row checkbox selection (bulk bar lives in the parent). */
  checkedRowIds?: ReadonlySet<string>
  onCheckedRowsChange?: (ids: Set<string>) => void
  fieldWidths?: Record<string, number>
  onFieldWidthsChange?: (widths: Record<string, number>) => void
  sorts?: Sort[]
  onColumnSort?: (fieldId: string, direction: Sort['direction']) => void
  onColumnFilter?: (field: Field) => void
  onHideField?: (fieldId: string) => void
  onDeleteField?: (fieldId: string) => void
  /** Row density from View → Плотность (maps grid config.rowHeight). */
  density?: 'compact' | 'regular'
}

export function SpreadsheetGrid(props: Props) {
  const { fields, groups, isGrouped, groupField, readOnly=false, relatedTitles={}, draftRow, savingDraft, draftError, people=[] } = props
  const toast = useToast()
  const root = useRef<HTMLDivElement>(null)
  const [collapsed,setCollapsed] = useState<Set<string>>(new Set())
  const rows = useMemo(() => [...groups.filter(group=>!collapsed.has(group.key)).flatMap(group=>group.rows), ...(draftRow ? [draftRow] : [])], [groups,draftRow,collapsed])
  const [anchor,setAnchor] = useState<GridPoint|null>(props.bookmark?.anchor ?? null)
  const [focus,setFocus] = useState<GridPoint|null>(props.bookmark?.focus ?? null)
  const [editing,setEditing] = useState<GridPoint|null>(null)
  const [typingValue,setTypingValue]=useState<string|undefined>(undefined)
  const [error,setError] = useState<Exclude<EditorResult,{ok:true}>|null>(null)
  const [pasteErrors,setPasteErrors] = useState<PasteSoftError[]>([])
  const [paste,setPaste] = useState<EditorCell[]|null>(null)
  const [flash,setFlash] = useState<GridPoint|null>(null)
  const undoRef = useRef<UndoEntry|null>(null)
  const pasteUndoRef = useRef<PasteUndo|null>(null)
  const flashTimer = useRef<number|null>(null)
  const undoAction = useRef<() => void>(() => {})
  const display = useMemo(() => groups.flatMap(group => [
    ...(isGrouped ? [{ key: `group:${group.key}`, group, row: null as TableRow | null }] : []),
    ...(collapsed.has(group.key) ? [] : group.rows.map(row => ({ key: row.id, group: null, row }))),
  ]), [groups, isGrouped, collapsed])
  const virtualKeys = useMemo(() => display.map(item => item.key), [display])
  const density = props.density ?? 'compact'
  const rowPx = density === 'regular' ? 48 : 36
  const virtual = useVirtualRows(root, virtualKeys, rowPx, display.flatMap((item, index) => item.row && (item.row.id === focus?.rowId || item.row.id === editing?.rowId) ? [index] : []))
  const [writing,setWriting] = useState(false)
  const [savingCell,setSavingCell]=useState(false)
  const [scrolledX,setScrolledX]=useState(false)
  const [widths,setWidths]=useState<Record<string, number>>(() => ({ ...(props.fieldWidths ?? {}) }))
  const checked = props.checkedRowIds ?? emptySet
  const selectableIds = useMemo(() => rows.filter(row => row.id !== draftRow?.id).map(row => row.id), [rows, draftRow])
  const checkAnchor = useRef<string | null>(null)
  const dragging = useRef(false), suppressClick = useRef(false)
  const filling = useRef<{ sourceBottom: number; targetBottom: number } | null>(null)
  const [fillPreview, setFillPreview] = useState<number | null>(null)
  const resizeRef = useRef<{ fieldId: string; startX: number; startWidth: number } | null>(null)
  const current = useRef({anchor,focus,editing,paste}); current.current={anchor,focus,editing,paste}
  const commitPromise = useRef<Promise<boolean>|null>(null), committing = useRef(false)
  const pasteRef = useRef(paste); pasteRef.current=paste
  const pasteCreatesRef = useRef<EditorRowWrite[]|null>(null)
  const pasteLock = useRef(false)
  const pasteRequest=useRef<Promise<EditorResult>|null>(null)
  const dirty=!!editing||!!paste||writing
  useUnsaved(`spreadsheet:${fields[0]?.tableId??'table'}`,dirty)
  useEffect(()=>{props.onDirtyChange?.(dirty);return()=>props.onDirtyChange?.(false)},[dirty,props.onDirtyChange])
  useEffect(()=>{props.onSavingChange?.(writing||savingCell);return()=>props.onSavingChange?.(false)},[writing,savingCell,props.onSavingChange])
  useEffect(()=>{const stop=()=>{dragging.current=false};window.addEventListener('pointerup',stop);return()=>window.removeEventListener('pointerup',stop)},[])
  useEffect(()=>{if(root.current&&props.bookmark){root.current.scrollLeft=props.bookmark.scrollLeft;root.current.scrollTop=props.bookmark.scrollTop;setScrolledX(props.bookmark.scrollLeft>0)}},[])
  useEffect(()=>{
    const port=root.current
    if(!port)return
    const sync=()=>setScrolledX(port.scrollLeft>0)
    sync()
    port.addEventListener('scroll',sync,{passive:true})
    return()=>port.removeEventListener('scroll',sync)
  },[])
  useEffect(()=>{setWidths({ ...(props.fieldWidths ?? {}) })},[props.fieldWidths])
  const widthOf=(field:Field)=>clampWidth(widths[field.id] ?? defaultColumnWidth(field))
  const setChecked=(next:Set<string>)=>{props.onCheckedRowsChange?.(next)}
  const toggleRow=(rowId:string,shift=false)=>{
    const result=nextRowSelection(checked,selectableIds,rowId,{shift,anchorId:checkAnchor.current})
    checkAnchor.current=result.anchorId
    setChecked(result.selected)
  }
  const toggleAll=()=>{
    const state=selectionState(checked,selectableIds)
    setChecked(selectAllRows(selectableIds,state!=='all'))
    checkAnchor.current=selectableIds[0]??null
  }
  const startResize=(fieldId:string,event:ReactPointerEvent<HTMLSpanElement>)=>{
    event.preventDefault();event.stopPropagation()
    const startWidth=widthOf(fields.find(field=>field.id===fieldId)!)
    resizeRef.current={fieldId,startX:event.clientX,startWidth}
    let latest=startWidth
    const move=(ev:PointerEvent)=>{
      const active=resizeRef.current;if(!active)return
      latest=clampWidth(active.startWidth+ev.clientX-active.startX)
      setWidths(current=>({...current,[active.fieldId]:latest}))
    }
    const up=()=>{
      const active=resizeRef.current;resizeRef.current=null
      window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up)
      if(!active)return
      const next={...widths,[active.fieldId]:latest}
      setWidths(next);props.onFieldWidthsChange?.(next)
    }
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up)
  }
  const autoWidth=(fieldId:string)=>{
    const field=fields.find(item=>item.id===fieldId);if(!field)return
    let max=measureText(field.name)+48
    for(const row of rows.slice(0,80)){
      const text=clipboardText(field,row.data[field.id],relatedTitles)
      max=Math.max(max,measureText(text)+32)
    }
    const next={...widths,[fieldId]:clampWidth(max)}
    setWidths(next);props.onFieldWidthsChange?.(next)
  }
  useEffect(()=>{
    if(!rows.length||!fields.length)return
    const id=props.selectedRowId
    if(id&&rows.some(row=>row.id===id)&&current.current.focus?.rowId!==id){
      const point={rowId:id,fieldId:fields.find(field=>field.id===current.current.focus?.fieldId)?.id??fields[0]!.id}
      setAnchor(point);setFocus(point);current.current={...current.current,anchor:point,focus:point}
    }else if(!current.current.focus||!rows.some(row=>row.id===current.current.focus?.rowId)){const point={rowId:rows[0]!.id,fieldId:fields[0]!.id};setAnchor(point);setFocus(point);current.current={...current.current,anchor:point,focus:point};props.onSelectRow?.(point.rowId)}
  },[props.selectedRowId,rows,fields])
  useEffect(()=>{props.onBookmarkChange?.({anchor,focus,scrollLeft:root.current?.scrollLeft??0,scrollTop:root.current?.scrollTop??0})},[anchor,focus,props.onBookmarkChange])
  const previousAuto=useRef<string|null>(null)
  useEffect(()=>{
    if(readOnly||!props.autoEditRowId||previousAuto.current===props.autoEditRowId)return
    const row=rows.find(row=>row.id===props.autoEditRowId),field=fields.find(field=>!isComputed(field.type))
    if(!row||!field)return
    previousAuto.current=row.id;const point={rowId:row.id,fieldId:field.id};setAnchor(point);setFocus(point);setEditing(point)
    requestAnimationFrame(()=>document.getElementById(cellId(point))?.scrollIntoView?.({block:'nearest',inline:'nearest',behavior:'smooth'}))
  },[props.autoEditRowId,rows,fields,readOnly])

  const index=(point:GridPoint|null)=>({row:rows.findIndex(row=>row.id===point?.rowId),column:fields.findIndex(field=>field.id===point?.fieldId)})
  const a=index(anchor),f=index(focus)
  const bounds={top:Math.min(a.row,f.row),bottom:Math.max(a.row,f.row),left:Math.min(a.column,f.column),right:Math.max(a.column,f.column)}
  const selectionValid=bounds.top>=0&&bounds.left>=0
  const selectedCount=selectionValid?(bounds.bottom-bounds.top+1)*(bounds.right-bounds.left+1):0

  const choose=(point:GridPoint,extend=false)=>{
    if(committing.current||pasteRef.current||savingDraft)return
    const apply=()=>{
      if(!extend||!current.current.anchor){setAnchor(point);current.current.anchor=point}
      setFocus(point);current.current.focus=point;props.onSelectRow?.(point.rowId)
    }
    if(draftRow&&point.rowId!==draftRow.id){
      if(draftIsEmpty(draftRow,fields)){props.onCancelDraft?.();apply();return}
      void (async()=>{if(!await props.onSaveDraft?.())return;apply()})()
      return
    }
    apply()
  }
  const scrollToPoint=(point:GridPoint)=>{
    requestAnimationFrame(()=>{
      const el=document.getElementById(cellId(point))
      const port=root.current
      if(!el||!port)return
      const er=el.getBoundingClientRect(), rr=port.getBoundingClientRect()
      const col=fields.findIndex(field=>field.id===point.fieldId)
      // Keep sticky # (+ first column when leaving it) visible while scrolling.
      const stickyLeft=36+(col>0&&fields[0]?widthOf(fields[0]!):0)
      const leftEdge=rr.left+stickyLeft
      if(er.left<leftEdge)port.scrollLeft-= leftEdge-er.left
      else if(er.right>rr.right)port.scrollLeft += er.right-rr.right
      if(er.top<rr.top+44)port.scrollTop -= rr.top+44-er.top
      else if(er.bottom>rr.bottom)port.scrollTop += er.bottom-rr.bottom
    })
  }
  const move=(dr:number,dc:number,extend=false)=>{
    const at=index(current.current.focus);if(at.row<0||at.column<0)return
    let row=at.row+dr,column=at.column+dc
    if(column>=fields.length){column=0;row++}else if(column<0){column=fields.length-1;row--}
    row=Math.max(0,Math.min(rows.length-1,row));column=Math.max(0,Math.min(fields.length-1,column))
    const point={rowId:rows[row]!.id,fieldId:fields[column]!.id};choose(point,extend)
    scrollToPoint(point)
  }
  const jump=(row:number,column:number,extend=false)=>{
    if(!rows.length||!fields.length)return
    const point={rowId:rows[Math.max(0,Math.min(rows.length-1,row))]!.id,fieldId:fields[Math.max(0,Math.min(fields.length-1,column))]!.id}
    choose(point,extend)
    scrollToPoint(point)
  }
  const startFill=(event:ReactPointerEvent)=>{
    if(readOnly||!selectionValid||event.button!==0)return
    event.preventDefault();event.stopPropagation()
    const source={...bounds}
    filling.current={sourceBottom:source.bottom,targetBottom:source.bottom}
    setFillPreview(source.bottom)
    const onMove=(ev:PointerEvent)=>{
      let rowIndex=-1
      const under=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('[data-grid-cell],[role="row"]') as HTMLElement|null
      if(under?.id?.startsWith('gridcell-')){
        const rest=under.id.slice('gridcell-'.length)
        rowIndex=rows.findIndex(row=>rest.startsWith(`${row.id}-`))
      }else if(under){
        const rowEl=under.closest('tr')
        const key=rowEl?.getAttribute('data-virtual-key')
        if(key)rowIndex=rows.findIndex(row=>row.id===key)
      }
      if(rowIndex<source.top)return
      filling.current={sourceBottom:source.bottom,targetBottom:rowIndex}
      setFillPreview(rowIndex)
    }
    const onUp=()=>{
      window.removeEventListener('pointermove',onMove)
      window.removeEventListener('pointerup',onUp)
      const target=filling.current?.targetBottom??source.bottom
      filling.current=null
      setFillPreview(null)
      if(target>source.bottom)void fillDown(target,source)
    }
    window.addEventListener('pointermove',onMove)
    window.addEventListener('pointerup',onUp)
  }
  const undoPaste=async()=>{
    const snap=pasteUndoRef.current
    if(!snap||readOnly||committing.current||pasteRef.current||savingDraft)return
    pasteUndoRef.current=null
    const restore=snap.cells
      .filter(cell=>!snap.createdIds.includes(cell.rowId))
      .map(cell=>({rowId:cell.rowId,fieldId:cell.fieldId,value:cell.base,base:cell.value}))
    if(restore.length&&props.onBatchChange){
      setWriting(true)
      try{
        const result=await props.onBatchChange(restore)
        if(!result.ok){setError(result);pasteUndoRef.current=snap;return}
      }catch{setError({ok:false,error:'Не удалось отменить вставку.'});pasteUndoRef.current=snap;return}
      finally{setWriting(false)}
    }
    for(const id of snap.createdIds)props.onDeleteRow(id,{silent:true})
    setPasteErrors([]);toast.push('Вставка отменена','ok')
  }
  const softPasteBanner=(issue:PasteSoftError)=>{
    const index=rows.findIndex(row=>row.id===issue.rowId)
    const rowNumber=(index>=0?index:0)+1+(props.rowOffset??0)
    return pasteCellErrorBanner(rowNumber,issue.message)
  }
  const applyPaste=async(cells:EditorCell[],creates?:EditorRowWrite[],options?:{softErrors?:PasteSoftError[];rowCount?:number;fillToast?:boolean}):Promise<boolean>=>{
    if(readOnly||pasteLock.current||!props.onBatchChange)return false
    if(!cells.length&&!(creates?.length)){
      if(options?.softErrors?.length){
        const issue=options.softErrors[0]!
        setPasteErrors(options.softErrors)
        setError({ok:false,error:softPasteBanner(issue),rowId:issue.rowId,fieldId:issue.fieldId})
      }
      return false
    }
    pasteLock.current=true;setWriting(true);setError(null)
    try{
      const request=props.onBatchChange(cells,creates??pasteCreatesRef.current??undefined);pasteRequest.current=request
      const result=await request
      if(!result.ok){setError(result);return false}
      setPaste(null);pasteRef.current=null;pasteCreatesRef.current=null
      const createdIds=(creates??[]).filter(write=>write.create).map(write=>write.id)
      pasteUndoRef.current={cells,createdIds}
      undoRef.current=null
      const count=options?.fillToast?cells.length:options?.rowCount??new Set(cells.map(cell=>cell.rowId).concat(createdIds)).size
      toast.push(options?.fillToast?filledCellsToast(count):pasteRowsToast(count),'ok',{label:'Отменить',run:()=>{void undoPaste()}},5000)
      if(options?.softErrors?.length){
        const issue=options.softErrors[0]!
        setPasteErrors(options.softErrors)
        setError({ok:false,error:softPasteBanner(issue),rowId:issue.rowId,fieldId:issue.fieldId})
      }else setPasteErrors([])
      return true
    }catch{setError({ok:false,error:'Не удалось сохранить вставку. Данные остались на экране — повторите попытку.'});return false}
    finally{pasteLock.current=false;pasteRequest.current=null;setWriting(false)}
  }
  const fillDown=async(targetBottom:number,source=bounds)=>{
    if(readOnly||!props.onBatchChange)return
    if(source.top<0||source.left<0)return
    const cells=planFillDown(rows,fields,source,targetBottom)
    if(!cells.length)return
    const ok=await applyPaste(cells,undefined,{fillToast:true})
    if(ok){
      const focusPoint={rowId:rows[Math.min(targetBottom,rows.length-1)]!.id,fieldId:fields[source.right]!.id}
      const anchorPoint={rowId:rows[source.top]!.id,fieldId:fields[source.left]!.id}
      setAnchor(anchorPoint);setFocus(focusPoint)
      current.current.anchor=anchorPoint;current.current.focus=focusPoint
    }
  }
  const fillDownRef=useRef(fillDown);fillDownRef.current=fillDown
  // Ctrl/⌘+D is a browser bookmark chord — catch it in capture while the grid is focused.
  useEffect(()=>{
    const onKey=(event:globalThis.KeyboardEvent)=>{
      if(!(event.ctrlKey||event.metaKey)||(event.key!=='d'&&event.key!=='D')||event.shiftKey)return
      if(document.activeElement!==root.current||current.current.editing||readOnly)return
      event.preventDefault();event.stopPropagation()
      const focusPoint=current.current.focus, anchorPoint=current.current.anchor
      const at={row:rows.findIndex(row=>row.id===focusPoint?.rowId),column:fields.findIndex(field=>field.id===focusPoint?.fieldId)}
      const an={row:rows.findIndex(row=>row.id===anchorPoint?.rowId),column:fields.findIndex(field=>field.id===anchorPoint?.fieldId)}
      if(at.row<0||at.column<0||an.row<0||an.column<0)return
      const source={top:Math.min(an.row,at.row),bottom:Math.max(an.row,at.row),left:Math.min(an.column,at.column),right:Math.max(an.column,at.column)}
      void fillDownRef.current(source.bottom,source)
    }
    window.addEventListener('keydown',onKey,true)
    return()=>window.removeEventListener('keydown',onKey,true)
  },[readOnly,fields,rows])
  const flush=useRef<()=>Promise<boolean>>(async()=>true)
  flush.current=async()=>{
    const active=document.activeElement
    if(active instanceof HTMLElement&&root.current?.contains(active)&&active!==root.current)active.blur()
    if(commitPromise.current&&!await commitPromise.current)return false
    if(pasteLock.current&&pasteRequest.current)await pasteRequest.current.catch(()=>{})
    if(pasteRef.current)return applyPaste(pasteRef.current,pasteCreatesRef.current??undefined)
    if(current.current.editing||committing.current)return false
    if(draftRow){
      if(draftIsEmpty(draftRow,fields)){props.onCancelDraft?.();return true}
      return (await props.onSaveDraft?.())??true
    }
    return true
  }
  useEffect(()=>{
    props.registerLeaveGuard?.({save:()=>flush.current(),discard:()=>{setEditing(null);current.current.editing=null;setPaste(null);pasteRef.current=null;pasteCreatesRef.current=null;setPasteErrors([]);setError(null)}})
    return()=>props.registerLeaveGuard?.(null)
  },[props.registerLeaveGuard])

  const markSaved=(point:GridPoint)=>{
    if(flashTimer.current)window.clearTimeout(flashTimer.current)
    setFlash(point)
    flashTimer.current=window.setTimeout(()=>{setFlash(currentFlash=>currentFlash?.rowId===point.rowId&&currentFlash.fieldId===point.fieldId?null:currentFlash);flashTimer.current=null},700)
  }
  const undoLast=async()=>{
    if(pasteUndoRef.current){await undoPaste();return}
    const entry=undoRef.current
    if(!entry){
      await props.onUndo?.()
      return
    }
    if(readOnly||committing.current||pasteRef.current||savingDraft)return
    undoRef.current=null
    const point={rowId:entry.rowId,fieldId:entry.fieldId}
    committing.current=true;setSavingCell(true);setError(null)
    try{
      const result=await props.onSetCell(point.rowId,point.fieldId,entry.previous,entry.next)
      if(result&&!result.ok){setError({...result,rowId:point.rowId,fieldId:point.fieldId});undoRef.current=entry;return}
      choose(point);markSaved(point);toast.push('Правка отменена','ok')
    }catch{setError({ok:false,error:'Не удалось отменить правку.',rowId:point.rowId,fieldId:point.fieldId});undoRef.current=entry}
    finally{committing.current=false;setSavingCell(false)}
  }
  undoAction.current=()=>{void undoLast()}
  useEffect(()=>{
    props.registerUndo?.(()=>undoAction.current())
    return()=>props.registerUndo?.(null)
  },[props.registerUndo])

  const addRowAfterLast=async(from:GridPoint)=>{
    const last=rows.at(-1)
    if(!last)return
    // After a successful commit the draft ref on the parent is current; local
    // `rows` may still show the pre-commit snapshot, so always save then add.
    if(draftRow?.id===from.rowId){
      if(!await props.onSaveDraft?.())return
      props.onAddRow(from.rowId)
      return
    }
    props.onAddRow(last.id)
  }

  const commit=(point:GridPoint,value:unknown,navigate?:'next'|'previous'|'below'|'above'|'save')=>{
    if(committing.current)return
    committing.current=true;setSavingCell(true);setError(null);setPasteErrors([])
    const row=rows.find(row=>row.id===point.rowId)
    const previous=row?.data[point.fieldId]??null
    const work=(async()=>{
      try{
        const result=await props.onSetCell(point.rowId,point.fieldId,value,previous)
        if(result&&!result.ok){
          setEditing(null);current.current.editing=null
          setError({...result,rowId:point.rowId,fieldId:point.fieldId})
          root.current?.focus({preventScroll:true})
          return false
        }
        setEditing(null);current.current.editing=null
        root.current?.focus({preventScroll:true})
        committing.current=false
        if(previous!==value){
          undoRef.current={rowId:point.rowId,fieldId:point.fieldId,previous,next:value}
          pasteUndoRef.current=null
          markSaved(point)
          toast.push('Изменено','ok',{label:'Отменить',run:()=>undoAction.current()},5000)
        }
        if(navigate==='save')await props.onSaveDraft?.()
        else if(navigate==='below'){
          const at=index(point)
          if(at.row>=0&&at.row===rows.length-1)await addRowAfterLast(point)
          else move(1,0)
        }
        else if(navigate)move(navigate==='above'?-1:0,navigate==='next'?1:navigate==='previous'?-1:0)
        return true
      }catch{
        setEditing(null);current.current.editing=null
        setError({ok:false,error:'Не удалось сохранить ячейку.',rowId:point.rowId,fieldId:point.fieldId})
        root.current?.focus({preventScroll:true})
        return false
      }
      finally{committing.current=false;setSavingCell(false)}
    })()
    commitPromise.current=work
  }
  const begin=(point:GridPoint,typed?:string)=>{
    const field=fields.find(field=>field.id===point.fieldId)
    if(readOnly||!field||isComputed(field.type)||pasteRef.current||savingDraft||committing.current)return
    if(field.type==='checkbox'){commit(point,!rows.find(row=>row.id===point.rowId)?.data[field.id]);return}
    setTypingValue(typed);setEditing(point);current.current.editing=point;setError(null);setPasteErrors([])
    // Soft reveal: if the cell already intersects the scrollport, do not yank
    // horizontally — popovers are portaled, so a partially-visible last column
    // must stay put when the editor opens.
    requestAnimationFrame(()=>{
      const el=document.getElementById(cellId(point))
      const port=root.current
      if(!el||!port)return
      const er=el.getBoundingClientRect(), rr=port.getBoundingClientRect()
      const outsideX=er.right<rr.left||er.left>rr.right
      const outsideY=er.bottom<rr.top||er.top>rr.bottom
      if(outsideX||outsideY) el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'})
      else if(er.top<rr.top-1||er.bottom>rr.bottom+1) el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'})
    })
  }
  const cancelEdit=()=>{
    const point=current.current.editing
    setEditing(null);current.current.editing=null;root.current?.focus({preventScroll:true})
    if(point&&draftRow?.id===point.rowId&&draftIsEmpty(draftRow,fields))props.onCancelDraft?.()
  }
  const copy=(event:ClipboardEvent)=>{
    if(editing||!selectionValid)return
    const values=rows.slice(bounds.top,bounds.bottom+1).map(row=>fields.slice(bounds.left,bounds.right+1).map(field=>clipboardText(field,row.data[field.id],relatedTitles)))
    event.preventDefault();event.clipboardData.setData('text/plain',toTsv(values))
  }
  const pasteCells=(event:ClipboardEvent)=>{
    if(readOnly||editing||!selectionValid||writing||savingDraft)return
    event.preventDefault()
    try{
      const matrix=parseTsv(event.clipboardData.getData('text/plain'))
      const plan=planGridPaste(matrix,rows,fields,bounds.top,bounds.left,relatedTitles,{rows:bounds.bottom-bounds.top+1,columns:bounds.right-bounds.left+1},people)
      const creates=groupEditorCells(plan.cells,plan.creates).filter(write=>write.create)
      if(!plan.cells.length&&!creates.length){
        if(plan.errors.length){
          const issue=plan.errors[0]!
          setPasteErrors(plan.errors)
          setError({ok:false,error:softPasteBanner(issue),rowId:issue.rowId,fieldId:issue.fieldId})
        }
        return
      }
      setPaste(plan.cells);pasteRef.current=plan.cells;pasteCreatesRef.current=creates.length?creates:null
      void applyPaste(plan.cells,creates.length?creates:undefined,{softErrors:plan.errors,rowCount:plan.rowCount})
    }catch(cause){setError({ok:false,error:cause instanceof Error?cause.message:'Проверьте вставляемые значения.',...(cause instanceof EditorInputError?{rowId:cause.rowId,fieldId:cause.fieldId}:{})})}
  }
  const handleKey=(event:KeyboardEvent)=>{
    if(event.target!==root.current||editing||!focus)return
    if((event.ctrlKey||event.metaKey)&&(event.key==='z'||event.key==='Z')&&!event.shiftKey){event.preventDefault();void undoLast();return}
    if((event.ctrlKey||event.metaKey)&&(event.key==='d'||event.key==='D')&&!event.shiftKey){
      event.preventDefault()
      if(selectionValid)void fillDown(bounds.bottom,bounds)
      return
    }
    if((event.ctrlKey||event.metaKey)&&event.key==='Enter'&&draftRow){event.preventDefault();void props.onSaveDraft?.();return}
    if(event.key==='Home'){
      event.preventDefault()
      const at=index(focus)
      if(event.ctrlKey||event.metaKey)jump(0,0,event.shiftKey)
      else jump(at.row,0,event.shiftKey)
      return
    }
    if(event.key==='End'){
      event.preventDefault()
      const at=index(focus)
      if(event.ctrlKey||event.metaKey)jump(rows.length-1,fields.length-1,event.shiftKey)
      else jump(at.row,fields.length-1,event.shiftKey)
      return
    }
    if(event.key.startsWith('Arrow')){
      event.preventDefault()
      const at=index(focus)
      if(event.ctrlKey||event.metaKey){
        if(event.key==='ArrowDown')jump(rows.length-1,at.column,event.shiftKey)
        else if(event.key==='ArrowUp')jump(0,at.column,event.shiftKey)
        else if(event.key==='ArrowRight')jump(at.row,fields.length-1,event.shiftKey)
        else jump(at.row,0,event.shiftKey)
        return
      }
      move(event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0,event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0,event.shiftKey)
      return
    }
    if(event.key==='Tab'){event.preventDefault();move(0,event.shiftKey?-1:1);return}
    if(event.shiftKey&&(event.key==='Enter'||event.key===' ')&&props.onOpenRow&&focus.rowId!==draftRow?.id){
      event.preventDefault();props.onOpenRow(focus.rowId);return
    }
    if(event.key==='Enter'||event.key==='F2'){event.preventDefault();begin(focus);return}
    if(event.key===' '&&fields.find(field=>field.id===focus.fieldId)?.type==='checkbox'){event.preventDefault();begin(focus);return}
    if(event.key==='Escape'){
      if(paste){setPaste(null);pasteRef.current=null;pasteCreatesRef.current=null;setError(null)}
      else if(checked.size){setChecked(new Set());checkAnchor.current=null}
      else{setAnchor(focus);current.current.anchor=focus}
      return
    }
    if(!readOnly&&!paste&&(event.key==='Delete'||event.key==='Backspace')){
      event.preventDefault()
      if(selectionValid&&bounds.left===0&&bounds.right===fields.length-1&&bounds.top===bounds.bottom){
        const row=rows[bounds.top]
        if(row&&row.id!==draftRow?.id){props.onDeleteRow(row.id);return}
      }
      const cells:EditorCell[]=[]
      try{
        for(let r=bounds.top;r<=bounds.bottom;r++)for(let c=bounds.left;c<=bounds.right;c++){
          const row=rows[r]!,field=fields[c]!
          if(isComputed(field.type))throw new EditorInputError(`Поле «${field.name}» вычисляется автоматически.`,row.id,field.id)
          cells.push({rowId:row.id,fieldId:field.id,value:field.type==='checkbox'?false:field.type==='relation'||field.type==='multi_select'||field.type==='member'?[]:null,base:row.data[field.id]??null})
        }
        pasteCreatesRef.current=null;setPaste(cells);pasteRef.current=cells;void applyPaste(cells)
      }catch(cause){setError({ok:false,error:cause instanceof Error?cause.message:'Не удалось очистить диапазон.'})}
      return
    }
    if(event.key==='?'||(event.shiftKey&&event.key==='/'))return
    if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&event.key.length===1){event.preventDefault();begin(focus,event.key)}
  }

  const renderRow=(row:TableRow)=>{
    const rowIndex=rows.findIndex(candidate=>candidate.id===row.id),isDraft=row.id===draftRow?.id
    const rowNumber=rowIndex+1+(props.rowOffset??0)
    const rowChecked=!isDraft&&checked.has(row.id)
    return <tr key={row.id} role="row" aria-rowindex={rowIndex + 2} data-virtual-key={row.id} ref={virtual.measure} data-checked={rowChecked||undefined}>
      <td role="rowheader" className={styles.number}>
        <span className={styles.rowTools}>
          <span className={styles.rowIndex}>{isDraft?'+':rowNumber}</span>
          {!isDraft&&!readOnly?(
            <button
              type="button"
              role="checkbox"
              className={styles.rowCheck}
              aria-checked={rowChecked}
              aria-label={rowChecked?`Снять выбор строки ${rowNumber}`:`Выбрать строку ${rowNumber}`}
              onClick={event=>{event.stopPropagation();toggleRow(row.id,event.shiftKey)}}
            >
              <span className={styles.checkMark}>{rowChecked?<IconCheck size={11} stroke={2.5}/>:null}</span>
            </button>
          ):null}
        </span>
      </td>
      {fields.map((field,columnIndex)=>{
        const point={rowId:row.id,fieldId:field.id}
        const inSelection=selectionValid&&rowIndex>=bounds.top&&rowIndex<=bounds.bottom&&columnIndex>=bounds.left&&columnIndex<=bounds.right
        const inFill=fillPreview!==null&&selectionValid&&rowIndex>bounds.bottom&&rowIndex<=fillPreview&&columnIndex>=bounds.left&&columnIndex<=bounds.right
        const selected=inSelection||inFill
        const active=focus?.rowId===row.id&&focus.fieldId===field.id,isEditing=editing?.rowId===row.id&&editing.fieldId===field.id
        const soft=pasteErrors.find(issue=>issue.rowId===row.id&&issue.fieldId===field.id)
        const issue=(error?.rowId===row.id&&error.fieldId===field.id)||(draftError?.rowId===row.id&&draftError.fieldId===field.id)||!!soft
        const queued=paste?.find(cell=>cell.rowId===row.id&&cell.fieldId===field.id)
        const saved=flash?.rowId===row.id&&flash.fieldId===field.id
        const computed=isComputed(field.type),choice=['relation','single_select','multi_select','member','email'].includes(field.type)&&!(field.type==='email'&&people.length===0)
        const value=queued?queued.value:row.data[field.id]
        const openable=columnIndex===0&&!isDraft&&!!props.onOpenRow&&!soft
        const showFillHandle=!readOnly&&!isDraft&&!isEditing&&selectionValid&&rowIndex===bounds.bottom&&columnIndex===bounds.right
        return <td key={field.id} id={cellId(point)} role="gridcell" data-grid-cell data-selected={selected||undefined} data-fill={inFill||undefined} data-row-checked={rowChecked||undefined} data-focus={active||undefined} data-computed={computed} data-draft={isDraft} data-editing={isEditing||undefined} data-saved={saved||undefined} aria-selected={selected} aria-readonly={readOnly||computed} aria-invalid={!!issue} aria-describedby={issue?'spreadsheet-error':undefined} className={columnIndex===0?styles.first:undefined}
          onPointerDown={event=>{if(event.button!==0||isEditing||savingDraft)return;suppressClick.current=true;dragging.current=event.pointerType!=='touch';choose(point,event.shiftKey);if(event.pointerType!=='touch'){event.preventDefault();root.current?.focus({preventScroll:true})}}}
          onPointerEnter={()=>{if(dragging.current)choose(point,true)}}
          onClick={event=>{if(suppressClick.current){suppressClick.current=false;return}if(!isEditing){root.current?.focus({preventScroll:true});choose(point,event.shiftKey)}}}
          onDoubleClick={()=>begin(point)}>
          {isEditing&&!readOnly?<fieldset disabled={savingCell} className="contents"><CellEditor field={field} value={typingValue??row.data[field.id]} relatedOptions={field.type==='relation'?relatedTitles[field.options.tableId]:undefined} people={people} onCommit={(value,navigate)=>commit(point,value,navigate)} onCancel={cancelEdit}/></fieldset>:
            isDraft&&computed?<span className="text-xs text-ink-muted">После сохранения</span>:<span className={styles.choice}><span
              className={openable?styles.openTitle:undefined}
              role={openable?'button':undefined}
              tabIndex={openable?0:undefined}
              aria-label={openable?'Открыть запись':undefined}
              title={openable?'Открыть запись':undefined}
              onClick={openable?(event)=>{event.stopPropagation();props.onOpenRow?.(row.id)}:undefined}
              onKeyDown={openable?(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();props.onOpenRow?.(row.id)}}:undefined}
            >{soft?<span className={styles.pasteRaw}>{soft.raw || '—'}</span>:<CellContent field={field} value={value} relatedTitles={relatedTitles} people={people}/>}</span>{choice&&!readOnly?<IconCaretDown size={12} aria-hidden/>:null}</span>}
          {showFillHandle?<span className={styles.fillHandle} role="presentation" aria-hidden onPointerDown={startFill}/>:null}
        </td>
      })}
      {!readOnly&&props.onAddField?<td role="gridcell"/>:null}
    </tr>
  }
  const notice=error??draftError
  const rangeStats=selectionValid&&selectedCount>1?selectionCurrencyStats(rows,fields,bounds):null
  const rangeStatus=selectionStatusText(selectedCount,rangeStats)
  const totalsRows=groups.flatMap(group=>group.rows).filter(row=>row.id!==draftRow?.id)
  const totals=tableTotals(totalsRows,fields)
  const copyRangeStatus=()=>{
    if(!rangeStatus||typeof navigator==='undefined'||!navigator.clipboard?.writeText)return
    void navigator.clipboard.writeText(selectionStatusCopyText(selectedCount,rangeStats)).then(()=>{
      toast.push('Скопировано','ok')
    }).catch(()=>{})
  }
  const firstWidth=`var(--grid-first-width,${fields[0]?widthOf(fields[0]):168}px)`
  const addFieldWidth=96
  const otherWidths=48+fields.slice(1).reduce((sum,field)=>sum+widthOf(field),0)+(!readOnly&&props.onAddField?addFieldWidth:0)
  const headerState=selectionState(checked,selectableIds)
  const columnActions=(field:Field):ColumnHeaderActions=>({
    onSort:direction=>props.onColumnSort?.(field.id,direction),
    onFilter:()=>props.onColumnFilter?.(field),
    onRename:name=>props.onRenameField(field.id,name),
    onEditType:()=>props.onEditField?.(field),
    onHide:()=>props.onHideField?.(field.id),
    onDelete:()=>props.onDeleteField?.(field.id),
  })
  return <div>
    <div className={styles.sheet} data-density={density} data-scrolled={scrolledX||undefined} data-selecting={checked.size>0||undefined} data-bulk={checked.size>0||undefined}>
      {notice?<div className={styles.error} id="spreadsheet-error" role="alert"><p>{notice.error}</p>{paste?<div className="flex gap-2"><Button type="button" variant="secondary" size="sm" disabled={writing} onClick={()=>void applyPaste(paste,pasteCreatesRef.current??undefined)}>Повторить вставку</Button><Button type="button" variant="secondary" size="sm" disabled={writing} onClick={()=>{setPaste(null);pasteRef.current=null;pasteCreatesRef.current=null;setError(null)}}>Отменить вставку</Button></div>:null}</div>:null}
      <div ref={root} role="grid" aria-label="Данные таблицы" aria-rowcount={rows.length+1} aria-colcount={fields.length+1} aria-activedescendant={focus?cellId(focus):undefined} aria-busy={writing||savingCell||savingDraft} tabIndex={0} onKeyDown={handleKey} onCopy={copy} onPaste={pasteCells} onScroll={event=>{virtual.onScroll();setScrolledX(event.currentTarget.scrollLeft>0);props.onBookmarkChange?.({anchor:current.current.anchor,focus:current.current.focus,scrollLeft:event.currentTarget.scrollLeft,scrollTop:event.currentTarget.scrollTop})}} className={styles.viewport}>
        <table role="presentation" className={styles.table} style={{width:`calc(${otherWidths}px + ${firstWidth})`}}>
          <colgroup><col style={{width:36}}/>{fields.map((field,index)=><col key={field.id} style={{width:index===0?firstWidth:widthOf(field)}}/>)}{!readOnly&&props.onAddField?<col style={{width:addFieldWidth}}/>:null}</colgroup>
          <thead role="rowgroup"><tr role="row">
            <th role="columnheader" className={styles.number}>
              {!readOnly?(
                <button
                  type="button"
                  role="checkbox"
                  className={styles.rowCheck}
                  aria-checked={headerState==='all'?true:headerState==='some'?'mixed':false}
                  aria-label="Выбрать все строки"
                  onClick={toggleAll}
                >
                  <span className={styles.checkMark}>{headerState==='all'?<IconCheck size={11} stroke={2.5}/>:headerState==='some'?<IconMinus size={11} stroke={2.5}/>:null}</span>
                </button>
              ):'#'}
            </th>
            {fields.map((field,i)=>{
              const sort=(props.sorts??[]).find(item=>item.fieldId===field.id)??null
              return <th key={field.id} role="columnheader" className={`${styles.headerCell} ${i===0?styles.first:''}`}>
                <ColumnHeaderMenu field={field} sort={sort} readOnly={readOnly||!props.onEditField} actions={columnActions(field)} />
                <span
                  className={styles.resizeHandle}
                  onPointerDown={event=>startResize(field.id,event)}
                  onDoubleClick={event=>{event.preventDefault();event.stopPropagation();autoWidth(field.id)}}
                  role="separator"
                  aria-orientation="vertical"
                  aria-label={`Изменить ширину «${field.name}»`}
                />
              </th>
            })}
            {!readOnly&&props.onAddField?<th role="columnheader"><button className={styles.headingAdd} type="button" onClick={props.onAddField}><IconPlus size={14} aria-hidden/>Поле</button></th>:null}
          </tr></thead>
          <tbody role="rowgroup">{virtual.items.map((item, i) => {
            const entry = display[item.index]!, previous = virtual.items[i - 1]
            const gap = item.start - (previous ? previous.start + previous.size : 0)
            return <Fragment key={entry.key}>{gap > 0 ? <tr aria-hidden="true"><td colSpan={fields.length+2} className={styles.spacer} style={{height:gap}} /></tr> : null}{entry.row ? renderRow(entry.row) : <tr role="row" data-virtual-key={entry.key} ref={virtual.measure}><td role="gridcell" colSpan={fields.length+(!readOnly&&props.onAddField?2:1)}><button type="button" aria-expanded={!collapsed.has(entry.group!.key)} className="flex min-h-8 items-center gap-2 text-sm" onClick={()=>setCollapsed(current=>{const next=new Set(current);next.has(entry.group!.key)?next.delete(entry.group!.key):next.add(entry.group!.key);return next})}><IconCaretDown size={14} className={collapsed.has(entry.group!.key)?'-rotate-90':''}/>{groupLabel(groupField,entry.group!.value)} <span className="text-ink-muted">{entry.group!.rows.length}</span>{(()=>{const sum=groupCurrencySum(entry.group!.rows,fields);return sum?<span className={styles.groupSum}>{sum}</span>:null})()}</button></td></tr>}</Fragment>
          })}
          {virtual.items.length && virtual.total > virtual.items.at(-1)!.start + virtual.items.at(-1)!.size ? <tr aria-hidden="true"><td colSpan={fields.length+2} className={styles.spacer} style={{height:virtual.total-virtual.items.at(-1)!.start-virtual.items.at(-1)!.size}} /></tr> : null}
            {draftRow?renderRow(draftRow):null}
            {!rows.length?<tr role="row"><td role="gridcell" colSpan={fields.length+2}><p className="py-8 text-center text-sm text-ink-muted">Записей пока нет или они не подходят под выбранный фильтр.</p></td></tr>:null}
          </tbody>
          {totals ? (
            <tfoot>
              <tr className={styles.totalsRow} role="row">
                <td className={styles.number} role="gridcell" />
                {fields.map((field, index) => {
                  if (index === 0) {
                    return <td key={field.id} className={styles.first} role="gridcell">{totals.rowLabel}</td>
                  }
                  const money = totals.currencies.find(item => item.fieldId === field.id)
                  if (money) return <td key={field.id} role="gridcell" className={styles.totalsMoney}>{money.label}</td>
                  const box = totals.checkboxes.find(item => item.fieldId === field.id)
                  if (box) return <td key={field.id} role="gridcell">{box.label}</td>
                  return <td key={field.id} role="gridcell" />
                })}
                {!readOnly && props.onAddField ? <td role="gridcell" /> : null}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {/* Outside the scrollport so horizontal pan never clips «Добавить строку». */}
      {!readOnly&&!draftRow?<button type="button" disabled={writing} onClick={()=>props.onAddRow()} className={styles.addRow}><IconPlus size={16} aria-hidden/>Добавить строку</button>:null}
    </div>
    {writing || paste || rangeStatus ? (
      <div className={styles.feedback} data-bulk={checked.size>0||undefined}>
        {writing || paste ? (
          <span role="status">{writing ? 'Сохраняем диапазон…' : 'Вставка ещё не сохранена'}</span>
        ) : (
          <button
            type="button"
            className={styles.feedbackBtn}
            role="status"
            title="Скопировать"
            onClick={copyRangeStatus}
          >
            <span>{selectedCellsLabelPart(selectedCount)}</span>
            {rangeStats ? (
              <>
                <span className={styles.feedbackSep}>·</span>
                <span>Сумма: <strong>{rangeStats.sumLabel}</strong></span>
                <span className={styles.feedbackSep}>·</span>
                <span>Среднее: <strong>{rangeStats.averageLabel}</strong></span>
              </>
            ) : null}
          </button>
        )}
      </div>
    ) : null}
  </div>
}

function selectedCellsLabelPart(count: number) {
  return selectedCellsLabel(count)
}

function cellId(point:GridPoint){return `gridcell-${point.rowId}-${point.fieldId}`}
function clampWidth(value:number){return Math.max(MIN_COL,Math.min(MAX_COL,Math.round(value)))}
/** Compact enough that a 7-column «Заявки» grid fits 1440 with right margin for the editor frame. */
function defaultColumnWidth(field:Field){
  if(field.type==='long_text')return 260
  if(field.type==='number'||field.type==='checkbox')return 120
  if(field.type==='date'||field.type==='datetime'||field.type==='single_select')return 148
  if(field.type==='member'||field.type==='email')return 200
  return 168
}
let measureCanvas: HTMLCanvasElement | undefined
function measureText(text:string){
  if(typeof document==='undefined')return Math.min(MAX_COL,Math.max(MIN_COL,text.length*8))
  measureCanvas??=document.createElement('canvas')
  const context=measureCanvas.getContext('2d')
  if(!context)return Math.min(MAX_COL,Math.max(MIN_COL,text.length*8))
  context.font='14px system-ui,sans-serif'
  return context.measureText(text).width
}
