'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconDots, IconPlus } from '@tabler/icons-react'
import type { View } from '@tableapp/schema'
import { Button, Modal, TextField } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import css from './view-tabs.module.css'

type TabsProps = {
  views: View[]
  activeView: View
  dirty: boolean
  readOnly?: boolean
  onSelectView: (id: string) => void
  onSaveCurrent: () => void
  onReset: () => void
  onSaveAs: (name: string) => void
  onRename: (id: string, name: string) => void
  onDelete: (id: string) => void
}

const LONG_PRESS_MS = 480

/** Quiet link next to «Вид» when the implicit «Все» has unsaved layout/filter changes. */
export function SaveAsViewLink({
  onSaveAs,
  className,
}: {
  onSaveAs: (name: string) => void
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  return (
    <>
      <button
        type="button"
        className={className ?? css.saveAsLink}
        onClick={() => { setName(''); setOpen(true) }}
      >
        Сохранить как вид
      </button>
      <Modal
        title="Сохранить текущий вид"
        open={open}
        onClose={() => setOpen(false)}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" className="whitespace-nowrap" onClick={() => setOpen(false)}>Отмена</Button>
            <Button
              type="button"
              size="sm"
              className="whitespace-nowrap"
              disabled={!name.trim()}
              onClick={() => { onSaveAs(name.trim()); setOpen(false) }}
            >
              Сохранить
            </Button>
          </>
        )}
      >
        <TextField
          label="Название вида"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Например, Срочные"
          autoFocus
        />
      </Modal>
    </>
  )
}

export function ViewTabs({
  views,
  activeView,
  dirty,
  readOnly = false,
  onSelectView,
  onSaveCurrent,
  onReset,
  onSaveAs,
  onRename,
  onDelete,
}: TabsProps) {
  const [saveOpen, setSaveOpen] = useState(false)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [menu, setMenu] = useState<{ id: string; left: number; top: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressFired = useRef(false)
  const labelId = useId()
  const defaultViewId = views[0]?.id
  useDismiss(!!menu, menuRef, () => setMenu(null))

  useEffect(() => {
    if (!menu) return
    const onScroll = () => setMenu(null)
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [menu])

  useEffect(() => () => {
    if (longPress.current) clearTimeout(longPress.current)
  }, [])

  // Tabs stay hidden until the user saves at least one custom view.
  if (views.length <= 1) return null

  const openSaveAs = () => {
    setName('')
    setSaveOpen(true)
  }
  const openRename = (id: string) => {
    const view = views.find(item => item.id === id)
    setRenameId(id)
    setName(view?.name ?? '')
    setMenu(null)
  }

  const openMenuAt = (id: string, left: number, top: number) => {
    setMenu({ id, left, top })
  }

  const openMenuFromEl = (id: string, el: HTMLElement) => {
    const rect = el.getBoundingClientRect()
    openMenuAt(id, rect.left, rect.bottom + 4)
  }

  const clearLongPress = () => {
    if (longPress.current) {
      clearTimeout(longPress.current)
      longPress.current = null
    }
  }

  const tabLabel = (view: View) => (view.id === defaultViewId ? 'Все' : view.name)

  return (
    <div className={css.wrap} aria-labelledby={labelId}>
      <span className="sr-only" id={labelId}>Виды таблицы</span>
      <div className={css.scroller} role="tablist" aria-label="Виды">
        {views.map(view => {
          const active = view.id === activeView.id
          const isDefault = view.id === defaultViewId
          const canMenu = !readOnly && !isDefault
          return (
            <div
              key={view.id}
              className={css.item}
              data-active={active || undefined}
              data-menu={canMenu || undefined}
            >
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className={css.tab}
                data-active={active || undefined}
                onClick={() => {
                  if (longPressFired.current) {
                    longPressFired.current = false
                    return
                  }
                  if (active && canMenu) {
                    const el = document.getElementById(`view-tab-${view.id}`)
                    if (el) openMenuFromEl(view.id, el)
                    return
                  }
                  onSelectView(view.id)
                }}
                onPointerDown={event => {
                  if (!canMenu || event.button !== 0) return
                  longPressFired.current = false
                  clearLongPress()
                  const target = event.currentTarget
                  longPress.current = setTimeout(() => {
                    longPressFired.current = true
                    openMenuFromEl(view.id, target)
                  }, LONG_PRESS_MS)
                }}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onPointerCancel={clearLongPress}
                onContextMenu={event => {
                  if (!canMenu) return
                  event.preventDefault()
                  openMenuAt(view.id, event.clientX, event.clientY)
                }}
                id={`view-tab-${view.id}`}
              >
                <span>{tabLabel(view)}</span>
                {active && dirty ? <span className={css.dot} aria-label="Есть несохранённые изменения" /> : null}
              </button>
              {canMenu ? (
                <button
                  type="button"
                  className={css.menuBtn}
                  aria-label={`Меню вида «${tabLabel(view)}»`}
                  aria-haspopup="menu"
                  tabIndex={active ? 0 : -1}
                  onClick={event => {
                    event.stopPropagation()
                    openMenuFromEl(view.id, event.currentTarget)
                  }}
                >
                  <IconDots size={14} aria-hidden />
                </button>
              ) : null}
            </div>
          )
        })}
        {!readOnly ? (
          <button type="button" className={css.add} aria-label="Сохранить текущий вид" onClick={openSaveAs}>
            <IconPlus size={16} aria-hidden />
          </button>
        ) : null}
        {dirty && !readOnly ? (
          <div className={css.dirty} role="status">
            <button type="button" className="link" onClick={onSaveCurrent}>Сохранить</button>
            <span aria-hidden>·</span>
            <button type="button" className="link" onClick={onReset}>Сбросить</button>
          </div>
        ) : null}
      </div>

      {menu && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              className={css.menu}
              role="menu"
              style={{ position: 'fixed', left: menu.left, top: menu.top, zIndex: 80 }}
            >
              <button type="button" role="menuitem" onClick={() => openRename(menu.id)}>Переименовать</button>
              <button
                type="button"
                role="menuitem"
                className={css.danger}
                onClick={() => { onDelete(menu.id); setMenu(null) }}
              >
                Удалить
              </button>
            </div>,
            document.body,
          )
        : null}

      <Modal
        title="Сохранить текущий вид"
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" className="whitespace-nowrap" onClick={() => setSaveOpen(false)}>Отмена</Button>
            <Button
              type="button"
              size="sm"
              className="whitespace-nowrap"
              disabled={!name.trim()}
              onClick={() => { onSaveAs(name.trim()); setSaveOpen(false) }}
            >
              Сохранить
            </Button>
          </>
        )}
      >
        <TextField
          label="Название вида"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Например, Срочные"
          autoFocus
        />
      </Modal>

      <Modal
        title="Переименовать вид"
        open={!!renameId}
        onClose={() => setRenameId(null)}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" className="whitespace-nowrap" onClick={() => setRenameId(null)}>Отмена</Button>
            <Button
              type="button"
              size="sm"
              className="whitespace-nowrap"
              disabled={!name.trim() || !renameId}
              onClick={() => {
                if (renameId) onRename(renameId, name.trim())
                setRenameId(null)
              }}
            >
              Сохранить
            </Button>
          </>
        )}
      >
        <TextField
          label="Название вида"
          value={name}
          onChange={event => setName(event.target.value)}
          autoFocus
        />
      </Modal>
    </div>
  )
}
