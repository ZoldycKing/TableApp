'use client'
import type { AppV2, AppV2Node } from '@tableapp/schema/app-v2'
import { builderV2DeleteAction } from '@/lib/builder-v2-delete-action'
import { nodeContext } from './model'
import { builderV2WorkingPath, builderV2ButtonContext } from '@/lib/builder-v2-working-scope'
import ui from './view.module.css'
import { useState } from 'react'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { builderV2ButtonAction } from '@/lib/builder-v2-button-action'
import type { BuilderV2Workflow } from '@/lib/builder-v2-workflow-types'
import { BuilderV2WorkflowEditor } from './workflow-editor'
import { BuilderV2WorkflowHistory } from './workflow-history'
import { Button, Checkbox, Select, ruPlural } from '@/components/ui'

export function BuilderV2DeleteActionSettings({ app, node, screenId, tables, onConfigure, onConfigureChain, onEditChain, onWorkflow, onOpen }: { app: AppV2; node: Extract<AppV2Node, { type: 'button' }>; screenId: string; tables?: readonly BuilderV2Table[]; onConfigure: (roles: string[] | null) => void; onConfigureChain?: (roles: string[] | null) => void; onEditChain?: (flow: BuilderV2Workflow) => string | null; onWorkflow: (id: string | null) => void; onOpen: () => void }) {
  const [stepsOpen, setStepsOpen] = useState(false), [historyOpen, setHistoryOpen] = useState(false)
  const action = builderV2DeleteAction(app, node), context = nodeContext(app, screenId, node.id), screen = app.screens.find(screen => screen.id === screenId)
  const chain = builderV2ButtonAction(app, node), chainRoles = chain ? [...new Set(app.policy.workflows.filter(grant => grant.workflowId === chain.flow.id).flatMap(grant => grant.audience.kind === 'roles' ? grant.audience.roleIds : []))] : []
  const roles = action ? [...new Set(app.policy.workflows.filter(grant => grant.workflowId === action.flow.id).flatMap(grant => grant.audience.kind === 'roles' ? grant.audience.roleIds : []))] : []
  const available = Boolean(screen?.contextTableId && screen.contextTableId === context.rowTableId && !context.formId && builderV2WorkingPath(app, screenId, node.id))
  const buttonContext = builderV2ButtonContext(app, screenId, node.id), chainAvailable = Boolean(buttonContext && !context.formId)
  const actionValue = action ? '__delete' : chain ? '__chain' : node.events.press ?? ''
  const flowOptions = app.workflows
    .filter(flow => flow.id !== action?.flow.id && flow.id !== chain?.flow.id && flow.input.rowTableId === context.rowTableId && flow.input.formId === context.formId && (flow.input.screenTableId ?? null) === (screen?.contextTableId ?? null))
    .map(flow => ({ value: flow.id, label: flow.name }))
  const stepCount = chain?.flow.steps.length ?? 0

  return (
    <section className={ui.formActionSettings} aria-label="Действие кнопки">
      <Select
        label="Действие"
        value={actionValue}
        onValue={value => {
          const owner = [app.roles.find(role => role.id === 'owner')?.id ?? app.roles[0]!.id]
          if (value === '__delete') onConfigure(owner)
          else if (value === '__chain') onConfigureChain?.(owner)
          else if (!value && action) onConfigure(null)
          else if (!value && chain) onConfigureChain?.(null)
          else onWorkflow(value || null)
        }}
        options={[
          { value: '', label: 'Без действия' },
          ...(onConfigureChain && chainAvailable && app.roles.length && !(node.events.press && !chain)
            ? [{ value: '__chain', label: 'Цепочка действий' }]
            : chain
              ? [{ value: '__chain', label: 'Цепочка действий' }]
              : []),
          ...flowOptions,
          ...((available && app.roles.length && !(node.events.press && !action)) || action
            ? [{ value: '__delete', label: 'Удалить открытую запись' }]
            : []),
        ]}
      />
      {chain ? (
        <>
          {buttonContext?.collection ? <p className={ui.hint}>Действие выполняется для той строки списка, в которой нажали кнопку.</p> : null}
          <fieldset>
            <legend>Кто может выполнять действие</legend>
            {app.roles.map(role => (
              <Checkbox
                key={role.id}
                label={role.name}
                checked={chainRoles.includes(role.id)}
                onChecked={checked => {
                  const next = checked ? [...chainRoles, role.id] : chainRoles.filter(id => id !== role.id)
                  onConfigureChain?.(next.length ? next : null)
                }}
              />
            ))}
          </fieldset>
          <div className={ui.formActionButtons}>
            {onEditChain && tables ? (
              <Button type="button" variant="secondary" onClick={() => setStepsOpen(true)}>
                {`Настроить шаги (${stepCount} ${ruPlural(stepCount, 'шаг', 'шага', 'шагов')})`}
              </Button>
            ) : null}
            <Button type="button" variant="secondary" onClick={onOpen}>Открыть рабочее действие</Button>
            <Button type="button" variant="secondary" onClick={() => setHistoryOpen(true)}>История выполнений</Button>
          </div>
          <p className={ui.hint}>После публикации пользователи с выбранной ролью смогут выполнять действие.</p>
        </>
      ) : null}
      {action ? (
        <>
          <fieldset>
            <legend>Кто может удалять записи</legend>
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
          <p className={ui.hint}>Удаление всегда требует подтверждения. Ограничения по владельцу записи сохраняются.</p>
          <div className={ui.formActionButtons}>
            <Button type="button" variant="secondary" onClick={onOpen}>Открыть рабочее действие</Button>
          </div>
        </>
      ) : null}
      {stepsOpen && chain && tables && onEditChain ? <BuilderV2WorkflowEditor app={app} itemContext={Boolean(buttonContext?.collection)} workflow={chain.flow} tables={tables} onSave={onEditChain} onClose={() => setStepsOpen(false)} /> : null}
      {historyOpen ? <BuilderV2WorkflowHistory appId={app.id} onClose={() => setHistoryOpen(false)} /> : null}
    </section>
  )
}
