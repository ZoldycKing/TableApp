'use client'

import type { AllowlistEntry, App, RoleId } from '@tableapp/schema'
import { customerWorkflows } from '@tableapp/schema'
import { roleName } from '@/lib/app-roles'
import type { TableSummary } from '@/lib/queries'
import { RolesSettings } from '@/components/builder/roles-settings'
import { RowRules } from '@/components/builder/row-rules'
import { ModuleGrantEditor } from './module-grant-editor'
import { Button, Select, TextField } from '@/components/ui'
import css from './apps-workspace.module.css'

const MODE_HINTS: Record<string, string> = {
  public:
    'Любой человек сможет войти по коду на свою почту.',
  allowlist: 'Добавьте почту человека и назначьте ему роль.',
}

/**
 * Доступ к приложению: кто входит, с какой ролью и какие строки видит.
 *
 * Роль отвечает на вопрос «что можно делать» и задаётся здесь, правило ниже —
 * на вопрос «с какими строками». Их намеренно видно рядом: почти все ошибки
 * в правах происходят оттого, что человек настроил одно и забыл про второе.
 */
export function AppAccessSettings({
  app,
  tables,
  onChange,
}: {
  app: App
  tables: TableSummary[]
  onChange: (next: App) => void
}) {
  if (app.moduleAccess) {
    return (
      <div className={css.stack} style={{ marginTop: 4 }}>
        <ModuleGrantEditor app={app} onChange={onChange} />
        <RowRules app={app} tables={tables} onChange={onChange} />
      </div>
    )
  }

  const setEntries = (entries: AllowlistEntry[]) => onChange({ ...app, allowlist: entries })

  /** Гостя в списке доступа не назначают: гость — это тот, кого в списке нет. */
  const assignable = app.roles
  const fallbackRole = assignable[0]?.id ?? 'staff'

  return (
    <div className={css.stack} style={{ marginTop: 4, maxWidth: '40rem' }}>
      <div className={css.stack}>
        <Select
          label="Кто может войти"
          value={app.accessMode}
          onValue={(value) => onChange({ ...app, accessMode: value as App['accessMode'] })}
          options={[
            { value: 'allowlist', label: 'Только люди из списка' },
            { value: 'public', label: 'Любой, у кого есть ссылка' },
          ]}
        />
        <p className={css.hint}>
          {MODE_HINTS[app.accessMode]}
          {app.accessMode === 'allowlist' && (app.booking || customerWorkflows(app).length > 0)
            ? ' Клиенты с оформленными заказами или записями также могут войти.'
            : ''}
        </p>
      </div>

      <RolesSettings app={app} onChange={onChange} />

      <section className={css.stack} aria-label="Люди с доступом">
        <h3 className={css.rowTitle} style={{ fontSize: 15 }}>Люди с доступом</h3>

        {app.allowlist.length === 0 ? (
          <p className={css.hint}>Список пока пуст. Добавьте человека, чтобы назначить ему роль.</p>
        ) : null}

        {app.allowlist.map((entry, index) => (
          <div key={`${entry.email}-${index}`} className={css.stack} style={{ padding: '12px 0', borderTop: '1px solid var(--sc-border)' }}>
            <div className={css.fields}>
              <div style={{ gridColumn: '1 / -1' }}>
                <TextField
                  label="Почта"
                  type="email"
                  maxLength={254}
                  defaultValue={entry.email}
                  onBlur={(event) => {
                    const email = event.target.value.trim().toLowerCase()
                    if (!email) return setEntries(app.allowlist.filter((_, at) => at !== index))
                    setEntries(app.allowlist.map((item, at) => (at === index ? { ...item, email } : item)))
                  }}
                />
              </div>
              <Select
                label="Роль"
                value={entry.roleId}
                onValue={(value) =>
                  setEntries(
                    app.allowlist.map((item, at) =>
                      at === index ? { ...item, roleId: value as RoleId } : item,
                    ),
                  )
                }
                options={[
                  ...(!assignable.some((role) => role.id === entry.roleId)
                    ? [{ value: entry.roleId, label: roleName(app, entry.roleId) }]
                    : []),
                  ...assignable.map((role) => ({ value: role.id, label: role.name })),
                ]}
              />
              <TextField
                label="Организация"
                defaultValue={entry.company}
                placeholder="Необязательно"
                onBlur={(event) =>
                  setEntries(
                    app.allowlist.map((item, at) =>
                      at === index ? { ...item, company: event.target.value.trim() } : item,
                    ),
                  )
                }
              />
            </div>
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setEntries(app.allowlist.filter((_, at) => at !== index))}
                aria-label={`Убрать доступ для ${entry.email || `участника ${index + 1}`}`}
              >
                Убрать
              </Button>
            </div>
          </div>
        ))}

        <div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setEntries([...app.allowlist, { email: '', roleId: fallbackRole, company: '' }])}
          >
            Добавить человека
          </Button>
        </div>
      </section>

      <RowRules app={app} tables={tables} onChange={onChange} />
    </div>
  )
}
