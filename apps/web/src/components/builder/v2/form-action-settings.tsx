'use client'

import type { AppV2 } from '@tableapp/schema/app-v2'
import { useState } from 'react'
import type { BuilderV2Form } from '@/lib/builder-v2-form-types'
import { builderV2SaveFormAction, builderV2FormSaveWorkflow } from '@/lib/builder-v2-form-action'
import ui from './view.module.css'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { BuilderV2Workflow } from '@/lib/builder-v2-workflow-types'
import { Button, Checkbox, Select, ruPlural } from '@/components/ui'
import { BuilderV2WorkflowEditor } from './workflow-editor'
import { BuilderV2WorkflowHistory } from './workflow-history'

export function BuilderV2FormActionSettings({ app, form, tables, onConfigure, onOpen, onWorkflow }: { app: AppV2; form: BuilderV2Form; tables: readonly BuilderV2Table[]; onConfigure: (roles: string[] | null) => void; onOpen: () => void; onWorkflow?: (flow: BuilderV2Workflow) => string | null }) {
  const [stepsOpen, setStepsOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const action = builderV2FormSaveWorkflow(app, form)
  const ready = builderV2SaveFormAction(app, form)
  const roles = action
    ? [...new Set(app.policy.workflows.filter(grant => grant.workflowId === action.flow.id && grant.audience.kind === 'roles').flatMap(grant => grant.audience.kind === 'roles' ? grant.audience.roleIds : []))]
    : []
  const stepCount = action?.flow.steps.length ?? 0

  if (form.events.submit && !action) {
    return <p className={ui.hint}>В действии есть шаг, который пока недоступен в рабочей форме. Описание сохранено без изменений.</p>
  }

  return (
    <section className={ui.formActionSettings} aria-label="Сохранение формы">
      <Select
        label="После отправки"
        value={action ? 'save' : 'check'}
        disabled={!app.roles.length}
        onValue={value => onConfigure(value === 'save' ? [app.roles.find(role => role.id === 'owner')?.id ?? app.roles[0]!.id] : null)}
        options={[
          { value: 'check', label: 'Только проверка' },
          { value: 'save', label: form.mode === 'edit' ? 'Сохранить изменения записи' : 'Создать запись в таблице' },
        ]}
      />
      {action ? (
        <>
          <fieldset>
            <legend>{form.mode === 'edit' ? 'Кто может изменять записи' : 'Кто может добавлять записи'}</legend>
            {app.roles.map(role => (
              <Checkbox
                key={role.id}
                label={role.name}
                checked={roles.includes(role.id)}
                onChecked={checked => {
                  const next = checked ? [...roles, role.id] : roles.filter(id => id !== role.id)
                  onConfigure(next.length ? next : null)
                }}
              />
            ))}
          </fieldset>
          {!ready ? (
            <>
              <p className={ui.hint}>Поля формы изменились. Подключите их к сохранению.</p>
              <Button type="button" variant="secondary" onClick={() => onConfigure(roles)}>Подключить поля</Button>
            </>
          ) : null}
          <div className={ui.formActionButtons}>
            <Button type="button" variant="secondary" disabled={!ready} onClick={onOpen}>Открыть рабочую форму</Button>
            {ready && onWorkflow ? (
              <Button type="button" variant="secondary" onClick={() => setStepsOpen(true)}>
                {`Настроить шаги (${stepCount} ${ruPlural(stepCount, 'шаг', 'шага', 'шагов')})`}
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={() => setHistoryOpen(true)}>История выполнений</Button>
          </div>
          <p className={ui.hint}>После публикации пользователи с выбранной ролью смогут сохранять данные этой формы в таблицу.</p>
          <p className={ui.hint}>Чтобы заменить подключённое поле, сначала выберите «Только проверка».</p>
        </>
      ) : null}
      {stepsOpen && ready && onWorkflow ? <BuilderV2WorkflowEditor app={app} form={form} tables={tables} onSave={onWorkflow} onClose={() => setStepsOpen(false)} /> : null}
      {historyOpen ? <BuilderV2WorkflowHistory appId={app.id} onClose={() => setHistoryOpen(false)} /> : null}
    </section>
  )
}
