'use client'

import type { App, Field, RowMatch } from '@tableapp/schema'
import { GUEST_ROLE } from '@tableapp/schema'
import { rolesForRowRules } from '@/lib/app-roles'
import type { TableSummary } from '@/lib/queries'
import { Button, Checkbox, Select } from '@/components/ui'
import { ShellIcon } from '../shell/icons'
import css from '../apps-workspace.module.css'

const TEXTUAL = new Set(['email', 'text'])

export function RowRules({ app, tables, onChange }: {
  app: App; tables: TableSummary[]; onChange: (next: App) => void
}) {
  const rules = app.rowAccessRules
  const setRules = (next: App['rowAccessRules']) => onChange({ ...app, rowAccessRules: next })
  const fieldsOf = (tableId: string): Field[] =>
    (tables.find(table => table.id === tableId)?.fields ?? []).filter(field => TEXTUAL.has(field.type))
  const add = () => {
    const table = tables[0]
    if (!table) return
    const candidates = fieldsOf(table.id)
    const chosen = candidates.find(field => field.type === 'email') ?? candidates[0]
    setRules([...rules, { tableId: table.id, fieldId: chosen?.id ?? '', match: 'email',
      appliesTo: [GUEST_ROLE, ...app.roles.filter(role => role.isDefault).map(role => role.id)] }])
  }
  const patch = (index: number, changes: Partial<App['rowAccessRules'][number]>) =>
    setRules(rules.map((rule, at) => at === index ? { ...rule, ...changes } : rule))

  return (
    <section className={css.stack} aria-label="Ограничения по строкам">
      <div>
        <h3 className={css.rowTitle} style={{ fontSize: 15 }}>Какие строки видит человек</h3>
        <p className={css.hint} style={{ marginTop: 6 }}>
          Показывайте строки с почтой или организацией человека. Сотрудники без таких ограничений видят все доступные им строки.
        </p>
      </div>
      {rules.map((rule, index) => {
        const fields = fieldsOf(rule.tableId)
        const companyKnown = app.allowlist.some(entry => entry.company.trim() !== '')
        return (
          <fieldset key={index} className={css.stack} style={{ border: 0, margin: 0, padding: '12px 0', borderTop: '1px solid var(--sc-border)', minWidth: 0 }}>
            <legend className={css.rowTitle} style={{ fontSize: 14 }}>Ограничение {index + 1}</legend>
            <div className={css.fields}>
              <Select
                label="Таблица"
                value={rule.tableId}
                onValue={(tableId) => {
                  const candidates = fieldsOf(tableId)
                  const chosen = candidates.find(field => field.type === 'email') ?? candidates[0]
                  patch(index, { tableId, fieldId: chosen?.id ?? '' })
                }}
                options={tables.map(table => ({ value: table.id, label: table.name }))}
              />
              <Select
                label="Колонка для сравнения"
                value={rule.fieldId}
                onValue={(fieldId) => patch(index, { fieldId })}
                placeholder="Выберите колонку"
                options={fields.map(field => ({ value: field.id, label: field.name }))}
              />
              <div style={{ gridColumn: '1 / -1' }}>
                <Select
                  label="Значение должно совпадать с"
                  value={rule.match}
                  onValue={(match) => patch(index, { match: match as RowMatch })}
                  options={[
                    { value: 'email', label: 'Почтой человека' },
                    { value: 'company', label: 'Организацией человека' },
                  ]}
                />
              </div>
            </div>
            {!fields.length ? (
              <p className={css.hint}>В этой таблице нет подходящих колонок. Добавьте колонку с почтой или текстом либо выберите другую таблицу.</p>
            ) : null}
            {rule.match === 'company' && !companyKnown ? (
              <p className={css.alert} style={{ color: 'var(--sc-text)' }}>
                Сначала укажите организацию человека в списке доступа. Без неё он не увидит строки по этому ограничению.
              </p>
            ) : null}
            <fieldset className={css.choiceGrid} style={{ border: 0, margin: 0, padding: 0 }}>
              <legend className={css.rowMeta} style={{ fontWeight: 500, color: 'var(--sc-text)', marginBottom: 4 }}>Для каких ролей</legend>
              {rolesForRowRules(app).map(role => (
                <Checkbox
                  key={role.id}
                  label={role.id === GUEST_ROLE ? `${role.name} (скрывает строки до входа)` : role.name}
                  checked={rule.appliesTo.includes(role.id)}
                  onChecked={() => patch(index, {
                    appliesTo: rule.appliesTo.includes(role.id)
                      ? rule.appliesTo.filter(item => item !== role.id)
                      : [...rule.appliesTo, role.id],
                  })}
                />
              ))}
            </fieldset>
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Удалить ограничение ${index + 1}`}
                onClick={() => setRules(rules.filter((_, at) => at !== index))}
              >
                <ShellIcon name="close" />
                Удалить ограничение
              </Button>
            </div>
          </fieldset>
        )
      })}
      <div>
        <Button type="button" variant="secondary" size="sm" onClick={add} disabled={tables.length === 0}>
          Добавить ограничение
        </Button>
      </div>
      {rules.length > 1 ? (
        <p className={css.hint}>Если для одной роли и таблицы добавлено несколько ограничений, достаточно совпадения по любому из них.</p>
      ) : null}
    </section>
  )
}
