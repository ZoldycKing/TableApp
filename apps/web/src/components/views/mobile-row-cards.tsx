'use client'

import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { IconCheck } from '@tabler/icons-react'
import type { Field } from '@tableapp/schema'
import { CellContent } from '@/components/grid/cell-content'
import { formatCell } from '@/lib/format'
import type { TableRow } from '@/lib/table-store'
import type { WorkspacePerson } from '@/lib/workspace-people'
import styles from './mobile-row-cards.module.css'

const LONG_PRESS_MS = 420

type Props = {
  rows: readonly TableRow[]
  titleField: Field | undefined
  detailFields: readonly Field[]
  people?: WorkspacePerson[]
  relatedTitles?: Record<string, { id: string; title: string }[]>
  checkedRowIds: ReadonlySet<string>
  readOnly?: boolean
  onOpenRow: (rowId: string) => void
  onCheckedRowsChange: (next: Set<string>) => void
  onAddRow?: () => void
}

export function MobileRowCards({
  rows,
  titleField,
  detailFields,
  people = [],
  relatedTitles,
  checkedRowIds,
  readOnly = false,
  onOpenRow,
  onCheckedRowsChange,
  onAddRow,
}: Props) {
  const selecting = checkedRowIds.size > 0
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const longPressed = useRef(false)

  const clearPress = () => {
    if (pressTimer.current) {
      clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }

  const toggle = (rowId: string) => {
    const next = new Set(checkedRowIds)
    if (next.has(rowId)) next.delete(rowId)
    else next.add(rowId)
    onCheckedRowsChange(next)
  }

  const startPress = (rowId: string) => {
    longPressed.current = false
    clearPress()
    pressTimer.current = setTimeout(() => {
      longPressed.current = true
      toggle(rowId)
    }, LONG_PRESS_MS)
  }

  const onCardPointerDown = (rowId: string, event: ReactPointerEvent) => {
    if (event.button !== 0) return
    startPress(rowId)
  }

  const onCardPointerUp = (rowId: string) => {
    clearPress()
    if (longPressed.current) {
      longPressed.current = false
      return
    }
    if (selecting) {
      toggle(rowId)
      return
    }
    onOpenRow(rowId)
  }

  return (
    <div className={styles.wrap} data-bulk={selecting || undefined}>
      {rows.length === 0 ? (
        <p className={styles.empty}>Под условия представления не попала ни одна строка.</p>
      ) : (
        <ul className={styles.list} aria-label="Записи карточками">
          {rows.map((row, index) => {
            const selected = checkedRowIds.has(row.id)
            const title = titleField ? formatCell(titleField, row.data[titleField.id]) : ''
            return (
              <li key={row.id}>
                <article
                  className={styles.card}
                  data-selected={selected || undefined}
                  tabIndex={0}
                  aria-label={title || `Запись ${index + 1}`}
                  onPointerDown={event => onCardPointerDown(row.id, event)}
                  onPointerUp={() => onCardPointerUp(row.id)}
                  onPointerLeave={clearPress}
                  onPointerCancel={clearPress}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      if (selecting) toggle(row.id)
                      else onOpenRow(row.id)
                    }
                  }}
                >
                  <button
                    type="button"
                    className={styles.check}
                    role="checkbox"
                    aria-checked={selected}
                    aria-label={selected ? `Снять выбор строки ${index + 1}` : `Выбрать строку ${index + 1}`}
                    onPointerDown={event => {
                      event.stopPropagation()
                      clearPress()
                    }}
                    onPointerUp={event => event.stopPropagation()}
                    onClick={event => {
                      event.stopPropagation()
                      clearPress()
                      toggle(row.id)
                    }}
                  >
                    {selected ? <IconCheck size={12} stroke={2.5} aria-hidden /> : null}
                  </button>
                  <div className={styles.body}>
                    <h3 className={styles.title}>
                      {title || <span className={styles.titleMuted}>Без названия</span>}
                    </h3>
                    {detailFields.length > 0 ? (
                      <div className={styles.rows}>
                        {detailFields.map(field => (
                          <div key={field.id} className={styles.row}>
                            <p className={styles.label}>{field.name}</p>
                            <div className={styles.value}>
                              <CellContent
                                field={field}
                                value={row.data[field.id]}
                                people={people}
                                relatedTitles={relatedTitles}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </article>
              </li>
            )
          })}
        </ul>
      )}
      {!readOnly && onAddRow ? (
        <button type="button" className={styles.add} onClick={onAddRow}>
          + Добавить строку
        </button>
      ) : null}
    </div>
  )
}
