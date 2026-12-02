'use client'

import { useEffect, useId, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { IconGripVertical } from '@tabler/icons-react'
import type { Field, View, ViewConfig } from '@tableapp/schema'
import { Select, Segmented, Switch } from '@/components/ui'
import { useDismiss } from '@/components/ui/dismiss'
import { useFloatingPanel } from '@/components/ui/floating-panel'
import ui from '@/components/ui/ui.module.css'
import {
  densityFromRowHeight,
  groupByOptions,
  moveFieldInOrder,
  orderedViewFields,
  rowHeightFromDensity,
  setSingleGroupBy,
  toggleHiddenField,
  type MobileGridLayout,
  type RowDensity,
} from '@/lib/view-layout'
import styles from './view-popover.module.css'

type Props = {
  open: boolean
  fields: readonly Field[]
  config: ViewConfig
  readOnly?: boolean
  trigger: RefObject<HTMLElement | null>
  /** Show Cards/Table switch only on narrow viewports. */
  showMobileLayout?: boolean
  mobileLayout?: MobileGridLayout
  onMobileLayout?: (layout: MobileGridLayout) => void
  onClose: () => void
  onConfigChange: (config: ViewConfig) => void
  onManageFields?: () => void
}

export function ViewPopover({
  open,
  fields,
  config,
  readOnly = false,
  trigger,
  showMobileLayout = false,
  mobileLayout = 'cards',
  onMobileLayout,
  onClose,
  onConfigChange,
  onManageFields,
}: Props) {
  const titleId = useId()
  const { panel, style } = useFloatingPanel(open, trigger, 'bottom')
  useDismiss(open, [trigger, panel], onClose)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropId, setDropId] = useState<string | null>(null)
  const dragFrom = useRef<number>(-1)

  useEffect(() => {
    if (!open) {
      setDragId(null)
      setDropId(null)
    }
  }, [open])

  if (!open || typeof document === 'undefined') return null

  const ordered = orderedViewFields(fields, config.fieldOrder)
  const hidden = new Set(config.hiddenFieldIds)
  const groupable = groupByOptions(fields)
  const groupValue = config.groupBy[0]?.fieldId ?? ''
  const density: RowDensity = 'rowHeight' in config
    ? densityFromRowHeight(config.rowHeight)
    : 'compact'

  const patch = (next: Partial<ViewConfig>) => {
    if (readOnly) return
    onConfigChange({ ...config, ...next } as ViewConfig)
  }

  const onDrop = (targetId: string) => {
    if (!dragId || readOnly) return
    const ids = ordered.map(field => field.id)
    const toIndex = ids.indexOf(targetId)
    if (toIndex < 0) return
    patch({ fieldOrder: moveFieldInOrder(fields, config.fieldOrder, dragId, toIndex) })
    setDragId(null)
    setDropId(null)
    dragFrom.current = -1
  }

  return createPortal(
    <div
      ref={panel as RefObject<HTMLDivElement>}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className={`${ui.menu} ${styles.panel}`}
      style={style}
    >
      <h2 id={titleId} className={styles.title}>Вид</h2>

      {showMobileLayout && onMobileLayout ? (
        <section className={styles.section} aria-labelledby={`${titleId}-layout`}>
          <h3 id={`${titleId}-layout`} className={styles.sectionTitle}>Отображение</h3>
          <Segmented
            label="Карточки или таблица"
            fullWidth
            value={mobileLayout}
            onValue={value => onMobileLayout(value as MobileGridLayout)}
            options={[
              { value: 'cards', label: 'Карточки' },
              { value: 'table', label: 'Таблица' },
            ]}
          />
        </section>
      ) : null}

      <section className={styles.section} aria-labelledby={`${titleId}-fields`}>
        <h3 id={`${titleId}-fields`} className={styles.sectionTitle}>Поля</h3>
        <div className={styles.fieldScroll} data-scrollable={ordered.length > 8 || undefined}>
          <ul className={styles.fieldList}>
            {ordered.map((field, index) => {
              const visible = !hidden.has(field.id)
              return (
                <li
                  key={field.id}
                  className={styles.fieldRow}
                  data-dragging={dragId === field.id || undefined}
                  data-drop={dropId === field.id || undefined}
                  onDragOver={event => {
                    event.preventDefault()
                    setDropId(field.id)
                  }}
                  onDrop={event => {
                    event.preventDefault()
                    onDrop(field.id)
                  }}
                >
                  <button
                    type="button"
                    className={styles.drag}
                    draggable={!readOnly}
                    aria-label={`Переместить «${field.name}»`}
                    disabled={readOnly}
                    onDragStart={() => {
                      setDragId(field.id)
                      dragFrom.current = index
                    }}
                    onDragEnd={() => {
                      setDragId(null)
                      setDropId(null)
                    }}
                  >
                    <IconGripVertical size={16} aria-hidden />
                  </button>
                  <span className={styles.fieldName}>{field.name}</span>
                  <span className={styles.switchWrap}>
                    <Switch
                      checked={visible}
                      disabled={readOnly || (visible && ordered.length - hidden.size <= 1)}
                      label={visible ? `Скрыть «${field.name}»` : `Показать «${field.name}»`}
                      onChecked={checked => {
                        patch({ hiddenFieldIds: toggleHiddenField(config.hiddenFieldIds, field.id, checked) })
                      }}
                    />
                  </span>
                </li>
              )
            })}
          </ul>
        </div>
        {onManageFields ? (
          <button
            type="button"
            className={styles.footerLink}
            onClick={() => {
              onClose()
              onManageFields()
            }}
          >
            Управление полями
          </button>
        ) : null}
      </section>

      <section className={styles.section} aria-labelledby={`${titleId}-group`}>
        <h3 id={`${titleId}-group`} className={styles.sectionTitle}>Группировать по</h3>
        <Select
          label="Группировать по"
          labelHidden
          compact
          disabled={readOnly || groupable.length === 0}
          value={groupValue}
          options={[
            { value: '', label: 'Без группировки' },
            ...groupable.map(field => ({ value: field.id, label: field.name })),
          ]}
          onValue={fieldId => patch({ groupBy: setSingleGroupBy(fields, fieldId) })}
        />
      </section>

      {'rowHeight' in config ? (
        <section className={styles.section} aria-labelledby={`${titleId}-density`}>
          <h3 id={`${titleId}-density`} className={styles.sectionTitle}>Плотность строк</h3>
          <Segmented
            label="Плотность строк"
            fullWidth
            value={density}
            onValue={value => {
              if (readOnly) return
              const next = rowHeightFromDensity(value as RowDensity)
              onConfigChange({ ...config, rowHeight: next } as View['config'])
            }}
            options={[
              { value: 'compact', label: 'Компактно', disabled: readOnly },
              { value: 'regular', label: 'Обычно', disabled: readOnly },
            ]}
          />
        </section>
      ) : null}
    </div>,
    document.body,
  )
}
