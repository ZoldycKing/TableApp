'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconDots, IconPlus } from '@tabler/icons-react'
import type { View } from '@tableapp/schema'
import { Button, Modal, TextField } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import css from './view-tabs.module.css'

type Props = {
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
}: Props) {
  const [saveOpen, setSaveOpen] = useState(false)
  const [renameId, setRenameId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [menu, setMenu] = useState<{ id: string; left: number; top: number } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  useDismiss(!!menu, menuRef, () => setMenu(null))

  useEffect(() => {
    if (!menu) return
    const onScroll = () => setMenu(null)
    window.addEventListener('scroll', onScroll, true)
    return () => window.removeEventListener('scroll', onScroll, true)
  }, [menu])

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

  return (
    <div className={css.wrap} aria-labelledby={labelId}>
      <span className="sr-only" id={labelId}>Виды таблицы</span>
      <div className={css.scroller} role="tablist" aria-label="Виды">
        {views.map(view => {
          const active = view.id === activeView.id
          return (
            <div key={view.id} className="inline-flex items-center">
              <button
                type="button"
                role="tab"
                aria-selected={active}
                className={css.tab}
                data-active={active || undefined}
                onClick={() => onSelectView(view.id)}
              >
                <span>{view.name}</span>
                {active && dirty ? <span className={css.dot} aria-label="Есть несохранённые изменения" /> : null}
              </button>
              {!readOnly ? (
                <button
                  type="button"
                  className={css.menuBtn}
                  aria-label={`Меню вида «${view.name}»`}
                  aria-haspopup="menu"
                  onClick={event => {
                    const rect = event.currentTarget.getBoundingClientRect()
                    setMenu({ id: view.id, left: rect.left, top: rect.bottom + 4 })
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
      </div>
      {dirty && !readOnly ? (
        <div className={css.dirty} role="status">
          <button type="button" className="link" onClick={onSaveCurrent}>Сохранить</button>
          <span aria-hidden>·</span>
          <button type="button" className="link" onClick={onReset}>Сбросить</button>
        </div>
      ) : null}

      {menu && typeof document !== 'undefined'
        ? createPortal(
            <div
              ref={menuRef}
              className={css.menu}
              role="menu"
              style={{ position: 'fixed', left: menu.left, top: menu.top, zIndex: 80 }}
            >
              <button type="button" role="menuitem" onClick={() => openRename(menu.id)}>Переименовать</button>
              {!views.find(view => view.id === menu.id)?.systemKey ? (
                <button
                  type="button"
                  role="menuitem"
                  className={css.danger ? undefined : 'danger'}
                  style={{ color: 'var(--sc-danger-text)' }}
                  onClick={() => { onDelete(menu.id); setMenu(null) }}
                >
                  Удалить
                </button>
              ) : null}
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
