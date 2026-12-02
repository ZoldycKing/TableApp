'use client'

import { isComputed } from '@tableapp/schema'
import type { AppV2, AppV2Binding, AppV2Json } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { BUILDER_V2_FORM_TYPES, builderV2FormInputs, type BuilderV2Input } from '@/lib/builder-v2-form-types'
import { Checkbox, DateField, Select, TextField, TimeField } from '@/components/ui'
import ui from './view.module.css'
import { nodeContext } from './model'

function LiteralValueEditor({
  field,
  value,
  onChange,
}: {
  field: NonNullable<BuilderV2Table['fields'][number]>
  value: AppV2Json
  onChange: (next: AppV2Json) => void
}) {
  if (field.type === 'single_select') {
    return (
      <Select
        label="Значение"
        value={String(value ?? '')}
        onValue={next => onChange(next || null)}
        options={[
          { value: '', label: 'Не выбрано' },
          ...(field.choices?.map(choice => ({ value: choice.id, label: choice.name })) ?? []),
        ]}
      />
    )
  }
  if (field.type === 'multi_select') {
    const selected = Array.isArray(value) ? value.map(String) : []
    return (
      <fieldset>
        <legend>Значение</legend>
        {(field.choices ?? []).map(choice => (
          <Checkbox
            key={choice.id}
            label={choice.name}
            checked={selected.includes(choice.id)}
            onChecked={checked => onChange(checked ? [...selected, choice.id] : selected.filter(id => id !== choice.id))}
          />
        ))}
      </fieldset>
    )
  }
  if (field.type === 'checkbox') {
    return (
      <Select
        label="Значение"
        value={String(value === true)}
        onValue={next => onChange(next === 'true')}
        options={[
          { value: 'false', label: 'Нет' },
          { value: 'true', label: 'Да' },
        ]}
      />
    )
  }
  if (field.type === 'date') {
    return (
      <DateField
        label="Значение"
        value={String(value ?? '')}
        onValue={onChange}
      />
    )
  }
  if (field.type === 'datetime') {
    const raw = String(value ?? '')
    const date = /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : ''
    const time = raw.includes('T') ? raw.slice(11, 16) : ''
    return (
      <>
        <DateField
          label="Дата"
          value={date}
          onValue={next => onChange(time ? `${next}T${time}` : next)}
        />
        <TimeField
          label="Время"
          value={time}
          onValue={next => onChange(date ? `${date}T${next}` : next)}
        />
      </>
    )
  }
  if (field.type === 'number') {
    return (
      <TextField
        label="Значение"
        type="number"
        step="any"
        value={String(value ?? '')}
        onChange={event => onChange(event.target.value === '' ? null : Number(event.target.value))}
      />
    )
  }
  return (
    <TextField
      label="Значение"
      type="text"
      maxLength={10000}
      value={String(value ?? '')}
      onChange={event => onChange(event.target.value)}
    />
  )
}

export function BuilderV2InputSettings({ app, input, screenId, tables, onChange }: { app: AppV2; input: BuilderV2Input; screenId: string; tables: readonly BuilderV2Table[]; onChange: (input: BuilderV2Input) => void }) {
  const context = nodeContext(app, screenId, input.id)
  const form = app.nodes.find(node => node.id === context.formId)
  const screen = app.screens.find(candidate => candidate.id === screenId)
  const table = tables.find(candidate => candidate.id === (form?.type === 'form' ? form.tableId : null))
  const field = table?.fields.find(candidate => candidate.id === input.fieldId)
  const screenTable = tables.find(candidate => candidate.id === screen?.contextTableId)
  const used = new Set(form?.type === 'form' ? builderV2FormInputs(app, form).filter(node => node.id !== input.id).map(node => node.fieldId) : [])
  const value = input.initialValue
  const scalar = Boolean(field && ['text', 'long_text', 'email', 'phone', 'url'].includes(field.type))
  const linked = field?.type === 'relation' && field.relationTableId === screenTable?.id
  const source = !value
    ? 'empty'
    : value.kind === 'literal'
      ? 'literal'
      : value.kind === 'record_ids' && value.record.kind === 'screen'
        ? 'record'
        : value.kind === 'user'
          ? 'user'
          : value.kind === 'screen_row'
            ? 'field'
            : 'custom'
  const initial = (initialValue: AppV2Binding | null) => onChange({ ...input, initialValue })
  const changeSource = (kind: string) => {
    if (kind === 'empty') initial(null)
    else if (kind === 'record' && screenTable) onChange({ ...input, readOnly: true, initialValue: { kind: 'record_ids', tableId: screenTable.id, record: { kind: 'screen' } } })
    else if (kind === 'user') initial({ kind: 'user', property: 'email' })
    else if (kind === 'field' && screenTable?.fields.length) {
      const match = screenTable.fields.find(candidate => candidate.type === field?.type)
      if (match) initial({ kind: 'screen_row', fieldId: match.id })
    }
    else initial({ kind: 'literal', value: field?.type === 'number' ? null : field?.type === 'checkbox' ? false : field?.type === 'multi_select' ? [] : '' })
  }
  const matching = screenTable?.fields.filter(candidate => candidate.type === field?.type) ?? []
  const fieldOptions = (table?.fields.filter(candidate => candidate.id === input.fieldId || (!isComputed(candidate.type) && !used.has(candidate.id) && BUILDER_V2_FORM_TYPES.includes(candidate.type))) ?? [])
    .map(candidate => ({ value: candidate.id, label: candidate.name }))
  const sourceOptions = [
    { value: 'empty', label: 'Без начального значения' },
    ...(field && !['relation', 'attachment', 'image', 'member'].includes(field.type) ? [{ value: 'literal', label: 'Задать значение' }] : []),
    ...(linked ? [{ value: 'record', label: `Открытая запись: ${screenTable?.name}` }] : []),
    ...(scalar ? [{ value: 'user', label: 'Данные пользователя' }] : []),
    ...(matching.length > 0 && !['relation', 'image', 'attachment'].includes(field?.type ?? '') ? [{ value: 'field', label: 'Поле открытой записи' }] : []),
    ...(source === 'custom' ? [{ value: 'custom', label: 'Настроенное значение' }] : []),
  ]

  return (
    <>
      <Select
        label="Поле таблицы"
        value={input.fieldId}
        onValue={next => {
          const chosen = table?.fields.find(candidate => candidate.id === next)
          if (chosen) onChange({ ...input, fieldId: chosen.id, name: chosen.name, label: chosen.name, initialValue: null, readOnly: false })
        }}
        options={fieldOptions}
      />
      {form?.type === 'form' && form.mode === 'edit' ? (
        <p className={ui.hint}>При открытии формы подставится текущее значение записи.</p>
      ) : (
        <>
          <Select
            label="Начальное значение"
            value={source}
            onValue={kind => {
              if (kind === 'custom') return
              changeSource(kind)
            }}
            options={sourceOptions}
          />
          {value?.kind === 'literal' && field ? (
            <LiteralValueEditor
              field={field}
              value={value.value}
              onChange={next => initial({ kind: 'literal', value: next })}
            />
          ) : null}
          {value?.kind === 'user' ? (
            <Select
              label="Что подставить"
              value={value.property}
              onValue={property => initial({ kind: 'user', property: property as 'email' | 'id' | 'name' | 'company' })}
              options={[
                { value: 'email', label: 'Почту пользователя' },
                { value: 'name', label: 'Имя пользователя' },
                { value: 'id', label: 'Идентификатор пользователя' },
                { value: 'company', label: 'Организацию пользователя' },
              ]}
            />
          ) : null}
          {value?.kind === 'screen_row' ? (
            <Select
              label="Поле открытой записи"
              value={value.fieldId}
              onValue={fieldId => initial({ kind: 'screen_row', fieldId })}
              options={matching.map(candidate => ({ value: candidate.id, label: candidate.name }))}
            />
          ) : null}
        </>
      )}
      <Checkbox
        label="Не разрешать менять значение"
        checked={Boolean(input.readOnly)}
        onChecked={readOnly => onChange({ ...input, readOnly })}
      />
    </>
  )
}
