'use client'

import { appV2ChildIds, type AppV2, type AppV2Node } from '@tableapp/schema/app-v2'
import { useCallback, useEffect, useId, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useDismiss } from '@/components/ui/dismiss'
import { useFloatingPanel } from '@/components/ui/floating-panel'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import { moveNode, NODE_KINDS, placeNode } from './model'

/** Always-false condition used as a hide marker (still valid for validateAppV2). */
export const HIDDEN_BLOCK_WHEN = {
  op: 'eq' as const,
  left: { kind: 'literal' as const, value: true },
  right: { kind: 'literal' as const, value: false },
}

export function isBlockHidden(node: AppV2Node): boolean {
  const when = node.visibleWhen
  if (!when || when.op !== 'eq') return false
  if (!('left' in when) || !('right' in when)) return false
  const left = when.left
  const right = when.right
  return left.kind === 'literal' && right.kind === 'literal' && left.value === true && right.value === false
}

export function hideBlock(node: AppV2Node): AppV2Node {
  return { ...node, visibleWhen: HIDDEN_BLOCK_WHEN }
}

export function showBlock(node: AppV2Node): AppV2Node {
  return { ...node, visibleWhen: null }
}

/** Top-level blocks on a screen (roots only — nested stay inside their parents). */
export function screenBlockIds(app: AppV2, screenId: string): readonly string[] {
  return app.screens.find(screen => screen.id === screenId)?.rootIds ?? []
}

/** Built-in flower «Сегодня» sections — rendered by template UI, not AppV2 roots. */
export const FLOWER_TODAY_TEMPLATE_BLOCKS = [
  { id: 'flower-today-kpi', name: 'Показатели', kind: 'Показатели', icon: 'gauge' },
  { id: 'flower-today-assemble', name: 'Собрать в ближайшие 2 часа', kind: 'Список', icon: 'list' },
  { id: 'flower-today-slots', name: 'Доставки по часам', kind: 'Список', icon: 'clock' },
  { id: 'flower-today-soon', name: 'Скоро продать', kind: 'Список', icon: 'leaf' },
] as const

export function isFlowerTodayScreen(app: AppV2, screenId: string): boolean {
  return Boolean(app.flower?.todayScreenId && app.flower.todayScreenId === screenId)
}

export function isFlowerTodayTemplateId(id: string): boolean {
  return FLOWER_TODAY_TEMPLATE_BLOCKS.some(block => block.id === id)
}

export function flowerTodayTemplateBlock(id: string) {
  return FLOWER_TODAY_TEMPLATE_BLOCKS.find(block => block.id === id)
}

export function blockLabel(node: AppV2Node): string {
  const kind = NODE_KINDS[node.type]?.[0] ?? node.type
  if (node.type === 'button' && node.label.trim()) return node.label.trim()
  if ((node.type === 'heading' || node.type === 'text') && node.name.trim()) return node.name.trim()
  return node.name.trim() || kind
}

type BlocksPanelProps = {
  app: AppV2
  screenId: string
  selectedId: string | null
  canEdit: boolean
  onSelect: (id: string) => void
  onAdd: () => void
  onMove: (id: string, delta: number) => void
  onHide: (id: string, hidden: boolean) => void
  onDelete: (id: string) => void
  onReorder: (orderedIds: readonly string[]) => void
}

export function BuilderBlocksPanel({
  app, screenId, selectedId, canEdit, onSelect, onAdd, onMove, onHide, onDelete, onReorder,
}: BlocksPanelProps) {
  const ids = screenBlockIds(app, screenId)
  const template = isFlowerTodayScreen(app, screenId)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const hasList = template || ids.length > 0

  return (
    <div className={styles.blocksSection}>
      <div className={styles.panelHeading}><h2>Блоки</h2></div>
      {hasList ? (
        <ul className={styles.blocksList} aria-label="Блоки экрана">
          {template
            ? FLOWER_TODAY_TEMPLATE_BLOCKS.map(block => {
                const selected = selectedId === block.id
                return (
                  <li key={block.id} className={styles.blockRow} data-template="" data-selected={selected || undefined}>
                    <button
                      type="button"
                      className={styles.blockRowMain}
                      aria-current={selected ? 'true' : undefined}
                      onClick={() => onSelect(block.id)}
                    >
                      <span className={styles.elementMark}><ProtoIcon name={block.icon} size={18} /></span>
                      <span className={styles.blockRowLabel}>
                        <strong>{block.name}</strong>
                        <small>{block.kind} · шаблон</small>
                      </span>
                    </button>
                  </li>
                )
              })
            : null}
          {ids.map((id, index) => {
            const node = app.nodes.find(item => item.id === id)
            if (!node) return null
            const hidden = isBlockHidden(node)
            const kind = NODE_KINDS[node.type]
            const selected = selectedId === id
            return (
              <li
                key={id}
                className={styles.blockRow}
                data-selected={selected || undefined}
                data-hidden={hidden || undefined}
                data-dragging={dragId === id || undefined}
                draggable={canEdit}
                onDragStart={event => {
                  if (!canEdit) return
                  setDragId(id)
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', id)
                }}
                onDragEnd={() => setDragId(null)}
                onDragOver={event => {
                  if (!canEdit || !dragId || dragId === id) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                }}
                onDrop={event => {
                  event.preventDefault()
                  if (!canEdit || !dragId || dragId === id) return
                  const next = [...ids]
                  const from = next.indexOf(dragId)
                  const to = next.indexOf(id)
                  if (from < 0 || to < 0) return
                  next.splice(from, 1)
                  next.splice(to, 0, dragId)
                  onReorder(next)
                  setDragId(null)
                }}
              >
                {canEdit ? (
                  <span className={styles.blockGrip} aria-hidden="true">
                    <ProtoIcon name="grip" size={16} />
                  </span>
                ) : null}
                <button
                  type="button"
                  className={styles.blockRowMain}
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => onSelect(id)}
                >
                  <span className={styles.elementMark}><ProtoIcon name={kind?.[2] ?? 'apps'} size={18} /></span>
                  <span className={styles.blockRowLabel}>
                    <strong>{blockLabel(node)}</strong>
                    <small>{kind?.[0] ?? node.type}{hidden ? ' · скрыт' : ''}</small>
                  </span>
                </button>
                {canEdit ? (
                  <BlockRowMenu
                    open={menuId === id}
                    onOpenChange={open => setMenuId(open ? id : null)}
                    canUp={index > 0}
                    canDown={index < ids.length - 1}
                    hidden={hidden}
                    onUp={() => { onMove(id, -1); setMenuId(null) }}
                    onDown={() => { onMove(id, 1); setMenuId(null) }}
                    onHide={() => { onHide(id, !hidden); setMenuId(null) }}
                    onDelete={() => { onDelete(id); setMenuId(null) }}
                  />
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={styles.help}>Пока нет блоков. Добавьте заголовок, список или кнопку.</p>
      )}
      {canEdit ? (
        <button type="button" className={styles.addBlock} onClick={onAdd}>
          <ProtoIcon name="plus" /><span>Добавить блок</span>
        </button>
      ) : null}
      {template ? (
        <p className={styles.help}>Блоки шаблона настраиваются автоматически. Можно добавить свои.</p>
      ) : ids.length ? (
        <p className={styles.help}>Нажмите блок в списке или в превью, чтобы настроить.</p>
      ) : null}
    </div>
  )
}

function BlockRowMenu({
  open, onOpenChange, canUp, canDown, hidden, onUp, onDown, onHide, onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  canUp: boolean
  canDown: boolean
  hidden: boolean
  onUp: () => void
  onDown: () => void
  onHide: () => void
  onDelete: () => void
}) {
  const [mounted, setMounted] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  const menuDomId = useId()
  const { panel, style } = useFloatingPanel(open, anchor, 'bottom', 'end')
  const close = useCallback(() => onOpenChange(false), [onOpenChange])
  useDismiss(open, [root, panel], close)
  useEffect(() => { setMounted(true) }, [])

  return (
    <div className={styles.blockRowMenu} ref={root}>
      <button
        type="button"
        ref={anchor}
        className={styles.iconButton}
        aria-label="Действия с блоком"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuDomId : undefined}
        onClick={() => onOpenChange(!open)}
      >
        <ProtoIcon name="more" size={16} />
      </button>
      {open && mounted
        ? createPortal(
            <div
              ref={panel as RefObject<HTMLDivElement>}
              className={styles.blockMenuPanel}
              id={menuDomId}
              role="menu"
              data-floating-panel=""
              style={style}
            >
              <button type="button" role="menuitem" disabled={!canUp} onClick={onUp}>
                <ProtoIcon name="up" size={16} />Выше
              </button>
              <button type="button" role="menuitem" disabled={!canDown} onClick={onDown}>
                <ProtoIcon name="down" size={16} />Ниже
              </button>
              <button type="button" role="menuitem" onClick={onHide}>
                <ProtoIcon name="eye" size={16} />{hidden ? 'Показать' : 'Скрыть'}
              </button>
              <button type="button" role="menuitem" data-danger="" onClick={onDelete}>
                <ProtoIcon name="trash" size={16} />Удалить
              </button>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}

/** Reorder screen rootIds to the given order (must be a permutation). */
export function reorderScreenRoots(app: AppV2, screenId: string, orderedIds: readonly string[]): AppV2 {
  const screen = app.screens.find(item => item.id === screenId)
  if (!screen) return app
  const current = new Set(screen.rootIds)
  if (orderedIds.length !== screen.rootIds.length || orderedIds.some(id => !current.has(id))) return app
  return {
    ...app,
    screens: app.screens.map(item => item.id === screenId ? { ...item, rootIds: [...orderedIds] } : item),
  }
}

/** After adding a node, move it so it sits right after `afterId` among siblings (or at end). */
export function placeNodeAfter(app: AppV2, screenId: string, nodeId: string, afterId: string | null): AppV2 {
  if (!afterId || afterId === nodeId) return app
  const parent = app.nodes.find(node => appV2ChildIds(node).includes(afterId))
  const parentId = parent?.id ?? null
  let next = app
  const currentParent = next.nodes.find(node => appV2ChildIds(node).includes(nodeId))
  if ((currentParent?.id ?? null) !== parentId) next = placeNode(next, screenId, nodeId, parentId)
  const siblings = parentId
    ? appV2ChildIds(next.nodes.find(node => node.id === parentId)!)
    : next.screens.find(screen => screen.id === screenId)?.rootIds ?? []
  const from = siblings.indexOf(nodeId)
  const target = siblings.indexOf(afterId)
  if (from < 0 || target < 0) return next
  const desired = target < from ? target + 1 : target
  let index = from
  while (index > desired) {
    next = moveNode(next, nodeId, -1)
    index -= 1
  }
  while (index < desired) {
    next = moveNode(next, nodeId, 1)
    index += 1
  }
  return next
}
