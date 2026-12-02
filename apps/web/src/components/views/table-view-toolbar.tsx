'use client'

import { useRef, useState, type ReactNode } from 'react'
import { ArrowsDownUpIcon, FunnelIcon } from '@phosphor-icons/react'
import { IconAdjustments } from '@tabler/icons-react'
import type { Field, View } from '@tableapp/schema'
import { countFilters } from '@/lib/apply-view'
import { viewSettingsActive, type MobileGridLayout } from '@/lib/view-layout'
import { Button, Modal, Select } from '@/components/ui'
import { FilterBuilder } from './filter-builder'
import { SortEditor } from './view-controls'
import { ViewPopover } from './view-popover'
import { SaveAsViewLink, ViewTabs } from './view-tabs'
import viewStyles from './view-popover.module.css'

function ToolButton({
  label,
  count = 0,
  icon,
  children,
}: {
  label: string
  count?: number
  icon: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={count > 0 ? `${label}: ${count}` : label}
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5"
      >
        {icon}
        <span>{label}</span>
        {count > 0 ? <span className="tabular-nums text-xs text-ink-muted">{count}</span> : null}
      </Button>
      <Modal
        title={label}
        open={open}
        size="lg"
        onClose={() => setOpen(false)}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
              Отмена
            </Button>
            <Button type="button" size="sm" onClick={() => setOpen(false)}>
              Готово
            </Button>
          </>
        }
      >
        {children}
      </Modal>
    </>
  )
}

type Props = {
  readOnly?: boolean
  views: View[]
  activeView: View
  fields: Field[]
  search: string
  hiddenCount: number
  viewDirty?: boolean
  trailing?: ReactNode
  showMobileLayout?: boolean
  mobileLayout?: MobileGridLayout
  onMobileLayout?: (layout: MobileGridLayout) => void
  onSelectView: (id: string) => void
  onSaveView?: () => void
  onResetView?: () => void
  onSaveViewAs?: (name: string) => void
  onRenameView: (id: string, name: string) => void
  onDeleteView: (id: string) => void
  onConfigChange: (config: View['config']) => void
  onSearch: (query: string) => void
  onOpenFields?: () => void
}

function ViewToolButton({
  activeView,
  fields,
  readOnly,
  showMobileLayout,
  mobileLayout,
  onMobileLayout,
  onConfigChange,
  onOpenFields,
  saveAs,
}: {
  activeView: View
  fields: Field[]
  readOnly: boolean
  showMobileLayout?: boolean
  mobileLayout?: MobileGridLayout
  onMobileLayout?: (layout: MobileGridLayout) => void
  onConfigChange: (config: View['config']) => void
  onOpenFields?: () => void
  saveAs?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLSpanElement>(null)
  const active = viewSettingsActive({
    hiddenFieldIds: activeView.config.hiddenFieldIds,
    groupBy: activeView.config.groupBy,
    rowHeight: 'rowHeight' in activeView.config ? activeView.config.rowHeight : undefined,
    showMobileLayout,
    mobileLayout,
  })
  return (
    <span className="inline-flex items-center gap-2">
      <span ref={trigger} className="inline-flex">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          aria-label={active ? 'Вид: есть изменения' : 'Вид'}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(value => !value)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <IconAdjustments size={16} aria-hidden />
          <span>Вид</span>
          {active ? <span className={viewStyles.badge} aria-hidden>•</span> : null}
        </Button>
      </span>
      {saveAs}
      <ViewPopover
        open={open}
        fields={fields}
        config={activeView.config}
        readOnly={readOnly}
        trigger={trigger}
        showMobileLayout={showMobileLayout}
        mobileLayout={mobileLayout}
        onMobileLayout={onMobileLayout}
        onClose={() => setOpen(false)}
        onConfigChange={onConfigChange}
        onManageFields={onOpenFields}
      />
    </span>
  )
}

export function TableViewToolbar({
  readOnly = false,
  views,
  activeView,
  fields,
  search,
  hiddenCount,
  viewDirty = false,
  trailing,
  showMobileLayout = false,
  mobileLayout = 'cards',
  onMobileLayout,
  onSelectView,
  onSaveView,
  onResetView,
  onSaveViewAs,
  onRenameView,
  onDeleteView,
  onConfigChange,
  onSearch,
  onOpenFields,
}: Props) {
  const config = activeView.config
  const filterCount = countFilters(config)
  const saveAs = !readOnly && viewDirty && onSaveViewAs
    ? <SaveAsViewLink onSaveAs={onSaveViewAs} />
    : null

  return (
    <div className="mb-4 flex min-w-0 flex-col gap-2" aria-label="Инструменты таблицы">
      <ViewTabs
        views={views}
        activeView={activeView}
        dirty={viewDirty}
        readOnly={readOnly}
        onSelectView={onSelectView}
        onSaveCurrent={() => onSaveView?.()}
        onReset={() => onResetView?.()}
        onSaveAs={name => onSaveViewAs?.(name)}
        onRename={onRenameView}
        onDelete={onDeleteView}
      />
      {/*
        ≥1280 (xl): tools + search flex-1 + trailing on one row.
        Narrower: search+trailing wrap together as a second row (basis-full), not a hanging CTA.
      */}
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="flex items-center gap-1.5 sm:hidden">
          <ToolButton
            label="Фильтр"
            count={filterCount + config.sorts.length}
            icon={<FunnelIcon size={16} aria-hidden />}
          >
            <MobileFilterTools
              fields={fields}
              config={config}
              onConfigChange={onConfigChange}
            />
          </ToolButton>
          <ViewToolButton
            activeView={activeView}
            fields={fields}
            readOnly={!!readOnly}
            showMobileLayout={showMobileLayout}
            mobileLayout={mobileLayout}
            onMobileLayout={onMobileLayout}
            onConfigChange={onConfigChange}
            onOpenFields={onOpenFields}
            saveAs={saveAs}
          />
        </div>

        <div className="hidden items-center gap-1.5 sm:flex">
          <ToolButton label="Фильтр" count={filterCount} icon={<FunnelIcon size={16} aria-hidden />}>
            <FilterBuilder
              fields={fields}
              group={config.filter}
              onChange={(filter) => onConfigChange({ ...config, filter })}
            />
          </ToolButton>
          <ToolButton label="Сортировка" count={config.sorts.length} icon={<ArrowsDownUpIcon size={16} aria-hidden />}>
            <SortEditor
              fields={fields}
              sorts={config.sorts}
              onChange={(sorts) => onConfigChange({ ...config, sorts })}
            />
          </ToolButton>
          <ViewToolButton
            activeView={activeView}
            fields={fields}
            readOnly={!!readOnly}
            showMobileLayout={showMobileLayout}
            mobileLayout={mobileLayout}
            onMobileLayout={onMobileLayout}
            onConfigChange={onConfigChange}
            onOpenFields={onOpenFields}
            saveAs={saveAs}
          />
        </div>

        <div className="flex min-w-0 flex-1 basis-full items-center gap-2 xl:basis-0 xl:min-w-[16rem]">
          <label className="min-w-0 flex-1">
            <span className="sr-only">Поиск по записям</span>
            <input
              type="search"
              aria-label="Поиск по записям"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Найти запись"
              className="min-h-9 w-full min-w-0 rounded-[var(--sc-radius-md)] border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-sm outline-none focus:border-accent-400"
            />
          </label>
          {trailing ? <div className="hidden shrink-0 sm:block [&_button]:whitespace-nowrap">{trailing}</div> : null}
        </div>
      </div>

      {trailing ? <div className="w-full sm:hidden [&_button]:w-full">{trailing}</div> : null}
      {hiddenCount > 0 ? <span className="text-xs text-ink-muted">Скрыто строк: {hiddenCount}</span> : null}
    </div>
  )
}

function MobileFilterTools({
  fields,
  config,
  onConfigChange,
}: {
  fields: Field[]
  config: View['config']
  onConfigChange: (config: View['config']) => void
}) {
  const [tool, setTool] = useState('filter')
  return (
    <>
      <div className="mb-5">
        <Select
          label="Настройка"
          value={tool}
          options={[
            { value: 'filter', label: 'Фильтр' },
            { value: 'sort', label: 'Сортировка' },
          ]}
          onValue={setTool}
        />
      </div>
      {tool === 'filter' ? (
        <FilterBuilder
          fields={fields}
          group={config.filter}
          onChange={(filter) => onConfigChange({ ...config, filter })}
        />
      ) : null}
      {tool === 'sort' ? (
        <SortEditor
          fields={fields}
          sorts={config.sorts}
          onChange={(sorts) => onConfigChange({ ...config, sorts })}
        />
      ) : null}
    </>
  )
}
