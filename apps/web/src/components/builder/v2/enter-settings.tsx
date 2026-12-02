'use client'

import { useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { builderV2EnterAction } from '@/lib/builder-v2-enter-action'
import { Button, Checkbox, Select, ruPlural } from '@/components/ui'
import { BuilderV2WorkflowEditor } from './workflow-editor'
import { BuilderV2WorkflowHistory } from './workflow-history'
import ui from './view.module.css'

export function BuilderV2EnterSettings({ app, screenId, tables, onConfigure, onWorkflow, onOpen, canOpen }: {
  app: AppV2
  screenId: string
  tables: readonly BuilderV2Table[]
  onConfigure: (roles: string[] | null) => void
  onWorkflow: (flow: AppV2['workflows'][number]) => string | null
  onOpen: () => void
  canOpen: boolean
}) {
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(false)
  const action = builderV2EnterAction(app, screenId)
  const screen = app.screens.find(candidate => candidate.id === screenId)!
  const roles = action
    ? [...new Set(app.policy.workflows.filter(grant => grant.workflowId === action.flow.id).flatMap(grant => grant.audience.kind === 'roles' ? grant.audience.roleIds : []))]
    : []
  const enterValue = action ? 'run' : screen.events.enter ? 'unsupported' : ''
  const stepCount = action?.flow.steps.length ?? 0
  const enterOptions = [
    { value: '', label: 'Ничего не делать' },
    ...(app.roles.length ? [{ value: 'run', label: 'Выполнить действие' }] : []),
    ...(screen.events.enter && !action ? [{ value: 'unsupported', label: 'Требует настройки' }] : []),
  ]

  return (
    <section className={ui.formActionSettings} aria-label="Действие при открытии экрана">
      <Select
        label="При открытии"
        value={enterValue}
        onValue={value => {
          if (value === 'unsupported') return
          onConfigure(value === 'run' ? [app.roles.find(role => role.id === 'owner')?.id ?? app.roles[0]!.id] : null)
        }}
        options={enterOptions}
      />
      {action ? (
        <>
          <fieldset>
            <legend>Для каких ролей</legend>
            {app.roles.map(role => (
              <Checkbox
                key={role.id}
                label={role.name}
                checked={roles.includes(role.id)}
                onChecked={checked => onConfigure(checked ? [...roles, role.id] : roles.filter(id => id !== role.id))}
              />
            ))}
          </fieldset>
          <div className={ui.formActionButtons}>
            <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
              {`Настроить шаги (${stepCount} ${ruPlural(stepCount, 'шаг', 'шага', 'шагов')})`}
            </Button>
            <Button type="button" variant="secondary" disabled={!canOpen} onClick={onOpen}>Проверить действие</Button>
            <Button type="button" variant="secondary" onClick={() => setHistory(true)}>История выполнений</Button>
          </div>
          <p className={ui.hint}>Запускается после открытия экрана. Обновление данных не запускает его повторно.</p>
          {!canOpen ? <p className={ui.hint}>Для проверки откройте карточку записи.</p> : null}
        </>
      ) : null}
      {open && action ? <BuilderV2WorkflowEditor app={app} workflow={action.flow} tables={tables} onSave={onWorkflow} onClose={() => setOpen(false)} /> : null}
      {history ? <BuilderV2WorkflowHistory appId={app.id} onClose={() => setHistory(false)} /> : null}
    </section>
  )
}
