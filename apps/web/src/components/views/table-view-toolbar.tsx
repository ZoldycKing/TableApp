'use client'

import { useState, type ReactNode } from 'react'
import type { Field, View, ViewType } from '@tableapp/schema'
import { countFilters } from '@/lib/apply-view'
import { VIEW_TYPE_LABELS } from '@/lib/field-labels'
import { Button, Modal, Select, TextField } from '@/components/ui'
import { FilterBuilder } from './filter-builder'
import { FieldVisibilityEditor, GroupEditor, SortEditor } from './view-controls'

function Control({ label, count = 0, children }: { label: string; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {label}
        {count > 0 ? <span className="text-xs text-ink-muted">{count}</span> : null}
      </Button>
      <Modal
        title={label}
        open={open}
        size="lg"
        onClose={() => setOpen(false)}
        footer={
          <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
            Готово
          </Button>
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
  leading?: ReactNode
  onSelectView: (id: string) => void
  onCreateView: (type: ViewType) => void
  onRenameView: (name: string) => void
  onDeleteView: () => void
  onConfigChange: (config: View['config']) => void
  onSearch: (query: string) => void
}

export function TableViewToolbar({
  readOnly = false,
  views,
  activeView,
  fields,
  search,
  hiddenCount,
  leading,
  onSelectView,
  onCreateView,
  onRenameView,
  onDeleteView,
  onConfigChange,
  onSearch,
}: Props) {
  const config = activeView.config
  return (
    <div className="mb-4 flex min-w-0 flex-wrap items-center gap-2" aria-label="Инструменты таблицы">
      {leading}
      <Select
        label="Представление таблицы"
        value={activeView.id}
        options={views.map((view) => ({ value: view.id, label: view.name }))}
        onValue={onSelectView}
      />
      <div className="sm:hidden">
        <Control label="Вид и фильтры">
          <MobileViewControls
            {...{
              readOnly,
              views,
              activeView,
              fields,
              search,
              hiddenCount,
              onSelectView,
              onCreateView,
              onRenameView,
              onDeleteView,
              onConfigChange,
              onSearch,
            }}
          />
        </Control>
      </div>
      <div className="hidden sm:contents">
        <Control label="Фильтр" count={countFilters(config)}>
          <FilterBuilder
            fields={fields}
            group={config.filter}
            onChange={(filter) => onConfigChange({ ...config, filter })}
          />
        </Control>
        <Control label="Сортировка" count={config.sorts.length}>
          <SortEditor
            fields={fields}
            sorts={config.sorts}
            onChange={(sorts) => onConfigChange({ ...config, sorts })}
          />
        </Control>
        <Control label="Группировка" count={config.groupBy.length}>
          <GroupEditor
            fields={fields}
            groupBy={config.groupBy}
            onChange={(groupBy) => onConfigChange({ ...config, groupBy })}
          />
        </Control>
        <Control label="Видимые поля" count={config.hiddenFieldIds.length}>
          <FieldVisibilityEditor
            fields={fields}
            hiddenFieldIds={config.hiddenFieldIds}
            onChange={(hiddenFieldIds) => onConfigChange({ ...config, hiddenFieldIds })}
          />
        </Control>
        {!readOnly ? (
          <Control label="Виды">
            <ViewManager {...{ views, activeView, onRenameView, onCreateView, onDeleteView }} />
          </Control>
        ) : null}
      </div>
      <label className="ml-auto flex min-w-0 flex-1 basis-40 items-center gap-2">
        <span className="sr-only">Поиск по записям</span>
        <input
          type="search"
          aria-label="Поиск по записям"
          value={search}
          onChange={(event) => onSearch(event.target.value)}
          placeholder="Найти запись"
          className="min-h-11 w-full min-w-0 rounded-full border border-sand-200 bg-surface px-4 py-2 text-sm outline-none focus:border-accent-400"
        />
      </label>
      {hiddenCount > 0 ? <span className="text-xs text-ink-muted">Скрыто строк: {hiddenCount}</span> : null}
    </div>
  )
}

function ViewManager({
  views,
  activeView,
  onRenameView,
  onCreateView,
  onDeleteView,
}: Pick<Props, 'views' | 'activeView' | 'onRenameView' | 'onCreateView' | 'onDeleteView'>) {
  return (
    <>
      <TextField
        label="Название представления"
        value={activeView.name}
        onChange={(event) => onRenameView(event.target.value)}
      />
      <p className="mb-3 mt-6 text-sm font-medium">Добавить представление</p>
      <div className="flex flex-wrap gap-2">
        {(['grid', 'kanban', 'calendar', 'gallery'] as ViewType[]).map((type) => (
          <Button
            type="button"
            key={type}
            variant="secondary"
            size="sm"
            onClick={() => onCreateView(type)}
          >
            {VIEW_TYPE_LABELS[type]}
          </Button>
        ))}
      </div>
      {views.length > 1 ? (
        <button
          type="button"
          onClick={onDeleteView}
          className="mt-6 min-h-11 rounded-lg px-3 text-sm text-red-700 hover:bg-red-50"
        >
          Удалить представление
        </button>
      ) : null}
    </>
  )
}

function MobileViewControls(props: Props) {
  const [tool, setTool] = useState('filter')
  const { fields, activeView, onConfigChange } = props
  const config = activeView.config
  const toolOptions = [
    { value: 'filter', label: 'Фильтр' },
    { value: 'sort', label: 'Сортировка' },
    { value: 'group', label: 'Группировка' },
    { value: 'fields', label: 'Видимые поля' },
    ...(props.readOnly ? [] : [{ value: 'views', label: 'Представления' }]),
  ]
  return (
    <>
      <div className="mb-5">
        <Select
          label="Настройка представления"
          value={tool}
          options={toolOptions}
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
      {tool === 'group' ? (
        <GroupEditor
          fields={fields}
          groupBy={config.groupBy}
          onChange={(groupBy) => onConfigChange({ ...config, groupBy })}
        />
      ) : null}
      {tool === 'fields' ? (
        <FieldVisibilityEditor
          fields={fields}
          hiddenFieldIds={config.hiddenFieldIds}
          onChange={(hiddenFieldIds) => onConfigChange({ ...config, hiddenFieldIds })}
        />
      ) : null}
      {tool === 'views' ? <ViewManager {...props} /> : null}
    </>
  )
}