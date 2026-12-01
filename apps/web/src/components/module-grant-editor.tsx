'use client'

import { useState } from 'react'
import { MODULE_DEFINITIONS, type App } from '@tableapp/schema'
import { setModuleGrant } from '@/lib/module-access'
import { Button, Select, TextField } from '@/components/ui'
import css from './apps-workspace.module.css'

export function ModuleGrantEditor({ app, onChange }: { app: App; onChange: (app: App) => void }) {
  const [email, setEmail] = useState('')
  const [moduleId, setModuleId] = useState(app.modules?.[0]?.id ?? '')
  const [selectedRole, setSelectedRole] = useState('')
  const module = app.modules?.find(item => item.id === moduleId)
  const roles = Object.values(module?.roles ?? {})
  const roleId = roles.includes(selectedRole) ? selectedRole : roles[0] ?? ''
  if (!app.moduleAccess) return null
  const change = (address: string, targetModule: string, role: string | null) =>
    onChange({ ...app, moduleAccess: setModuleGrant(app.moduleAccess!, address, targetModule, role) })

  return (
    <section className={css.stack} aria-label="Доступ сотрудников">
      <div>
        <h3 className={css.rowTitle} style={{ fontSize: 15 }}>Доступ сотрудников</h3>
        <p className={css.hint} style={{ marginTop: 6 }}>
          Выберите, с чем будет работать сотрудник и какую роль он получит. Можно открыть несколько разделов.
        </p>
      </div>
      {app.moduleAccess.grants.length ? (
        <ul className={css.list}>
          {app.moduleAccess.grants.map(grant => {
            const assignedModule = app.modules!.find(item => item.id === grant.moduleId)!
            const name = MODULE_DEFINITIONS[assignedModule.kind].name
            return (
              <li key={`${grant.email}:${grant.moduleId}`} className={css.row}>
                <div className={css.rowBody}>
                  <p className={css.rowTitle}>{grant.email}</p>
                  <p className={css.rowMeta}>{name}</p>
                  <Select
                    label="Роль"
                    value={grant.roleId}
                    onValue={(value) => change(grant.email, grant.moduleId, value)}
                    options={Object.values(assignedModule.roles ?? {}).map(id => ({
                      value: id,
                      label: app.roles.find(role => role.id === id)?.name ?? id,
                    }))}
                  />
                  <div className={css.rowActs}>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Убрать доступ для ${grant.email} к «${name}»`}
                      onClick={() => change(grant.email, grant.moduleId, null)}
                    >
                      Убрать доступ
                    </Button>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className={css.hint}>Сотрудники ещё не добавлены.</p>
      )}
      <form
        className={css.stack}
        onSubmit={event => {
          event.preventDefault()
          if (roleId) {
            change(email, moduleId, roleId)
            setEmail('')
          }
        }}
      >
        <div className={css.fields}>
          <div style={{ gridColumn: '1 / -1' }}>
            <TextField
              label="Почта сотрудника"
              type="email"
              required
              maxLength={254}
              value={email}
              onChange={event => setEmail(event.target.value)}
            />
          </div>
          <Select
            label="К чему дать доступ"
            value={moduleId}
            onValue={setModuleId}
            options={(app.modules ?? []).map(item => ({
              value: item.id,
              label: MODULE_DEFINITIONS[item.kind].name,
            }))}
          />
          <Select
            label="Рабочая роль"
            value={roleId}
            onValue={setSelectedRole}
            options={roles.map(id => ({
              value: id,
              label: app.roles.find(role => role.id === id)?.name ?? id,
            }))}
          />
        </div>
        <div>
          <Button type="submit" variant="secondary" size="sm" disabled={!roleId}>
            Добавить сотрудника
          </Button>
        </div>
      </form>
    </section>
  )
}
