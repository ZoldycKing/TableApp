'use client'

import type { Field, ViewOf } from '@tableapp/schema'
import { Select } from '@/components/ui'
import type { TableRow } from '@/lib/table-store'
import { RowCard } from './card'

type GalleryProps = {
  readOnly?: boolean
  view: ViewOf<'gallery'>
  fields: Field[]
  shownFields: Field[]
  rows: TableRow[]
  titleField: Field | undefined
  onConfigChange: (config: ViewOf<'gallery'>['config']) => void
  onAddRow: () => void
  onOpenRow?: (id: string) => void
}

const IMAGE_TYPES = new Set(['image', 'attachment'])

const CARD_COLUMNS: Record<string, string> = {
  small: 'grid-cols-2 md:grid-cols-4 xl:grid-cols-6',
  medium: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
  large: 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3',
}

export function GalleryView({
  readOnly = false,
  view,
  fields,
  shownFields,
  rows,
  titleField,
  onConfigChange,
  onAddRow,
  onOpenRow,
}: GalleryProps) {
  const covers = fields.filter((field) => IMAGE_TYPES.has(field.type))
  const coverField = fields.find((field) => field.id === view.config.coverFieldId) ?? covers[0]
  const detailFields = shownFields.filter((field) => field.id !== titleField?.id).slice(0, 4)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Select
          label="Размер карточек"
          labelHidden
          disabled={readOnly}
          value={view.config.cardSize}
          options={[
            { value: 'small', label: 'мелкие' },
            { value: 'medium', label: 'средние' },
            { value: 'large', label: 'крупные' },
          ]}
          onValue={(cardSize) => {
            if (!readOnly) onConfigChange({ ...view.config, cardSize: cardSize as 'small' | 'medium' | 'large' })
          }}
        />

        {covers.length > 0 ? (
          <Select
            label="Обложка"
            labelHidden
            disabled={readOnly}
            value={coverField?.id ?? ''}
            options={[
              { value: '', label: 'без обложки' },
              ...covers.map((field) => ({ value: field.id, label: field.name })),
            ]}
            onValue={(fieldId) => {
              if (!readOnly) onConfigChange({ ...view.config, coverFieldId: fieldId || null })
            }}
          />
        ) : null}
      </div>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-[var(--color-border-subtle)] px-4 py-8 text-center text-sm text-[var(--color-ink-muted)]">
          Под условия представления не попала ни одна строка.
        </p>
      ) : (
        <div className={`grid gap-3 ${CARD_COLUMNS[view.config.cardSize] ?? CARD_COLUMNS.medium}`}>
          {rows.map((row) => (
            <RowCard
              key={row.id}
              row={row}
              titleField={titleField}
              detailFields={detailFields}
              onClick={onOpenRow ? () => onOpenRow(row.id) : undefined}
            />
          ))}
        </div>
      )}

      {!readOnly ? <button
        type="button"
        onClick={onAddRow}
        className="rounded-lg border border-dashed border-[var(--color-border-subtle)] px-4 py-2 text-sm text-[var(--color-ink-muted)] hover:border-accent-400 hover:text-accent-700"
      >
        + Строка
      </button> : null}
    </div>
  )
}
