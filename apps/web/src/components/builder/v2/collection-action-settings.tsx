'use client'
import { useState } from 'react'
import type { AppV2, AppV2Node } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { BuilderV2Workflow } from '@/lib/builder-v2-workflow-types'
import { builderV2NodeAction } from '@/lib/builder-v2-button-action'
import { collectionCardScreen } from './collection-navigation'
import { BuilderV2WorkflowEditor } from './workflow-editor'
import ui from './view.module.css'
import { Button, Checkbox, Select, ruPlural } from '@/components/ui'

export function CollectionActionSettings({ app, node, tables, onCard, onConfigure, onWorkflow, onOpen }: { app: AppV2; node: Extract<AppV2Node, { type: 'collection' }>; tables: readonly BuilderV2Table[]; onCard: (id: string | null | 'create') => void; onConfigure?: (roles: string[] | null) => void; onWorkflow?: (flow: BuilderV2Workflow) => string | null; onOpen?: () => void }) {
  const [open, setOpen] = useState(false)
  const card = collectionCardScreen(app, node), action = builderV2NodeAction(app, node), chain = !card && action
  const tableId = app.sources.find(source => source.id === node.sourceId)?.tableId
  const roles = action ? [...new Set(app.policy.workflows.filter(grant => grant.workflowId === action.flow.id).flatMap(grant => grant.audience.kind === 'roles' ? grant.audience.roleIds : []))] : []
  const value = card ?? (chain ? '__chain' : node.events.itemPress ? '__unsupported' : '')
  const stepCount = action?.flow.steps.length ?? 0

  return (
    <section className={ui.formActionSettings} aria-label="Нажатие на строку">
      <Select
        label="При нажатии"
        value={value}
        onValue={next => {
          if (next === '__unsupported') return
          if (next === '__chain') onConfigure?.([app.roles.find(role => role.id === 'owner')?.id ?? app.roles[0]!.id])
          else if (!next && onConfigure) onConfigure(null)
          else onCard(next || null)
        }}
        options={[
          { value: '', label: 'Без действия' },
          ...((onConfigure && app.roles.length) || chain ? [{ value: '__chain', label: 'Цепочка действий' }] : []),
          ...(node.events.itemPress && !action ? [{ value: '__unsupported', label: 'Требует настройки' }] : []),
          ...app.screens.filter(screen => screen.contextTableId === tableId).map(screen => ({ value: screen.id, label: screen.name })),
        ]}
      />
      {chain ? (
        <>
          <fieldset>
            <legend>Кто может выполнять действие</legend>
            {app.roles.map(role => (
              <Checkbox
                key={role.id}
                label={role.name}
                checked={roles.includes(role.id)}
                onChecked={checked => {
                  const next = checked ? [...roles, role.id] : roles.filter(id => id !== role.id)
                  onConfigure?.(next.length ? next : null)
                }}
              />
            ))}
          </fieldset>
          <div className={ui.formActionButtons}>
            {onWorkflow ? (
              <Button type="button" variant="secondary" onClick={() => setOpen(true)}>
                {`Настроить шаги (${stepCount} ${ruPlural(stepCount, 'шаг', 'шага', 'шагов')})`}
              </Button>
            ) : null}
            {onOpen ? <Button type="button" variant="secondary" onClick={onOpen}>Проверить на строке</Button> : null}
          </div>
          <p className={ui.hint}>Нажатие на строку выполнит эти шаги. Кнопки внутри строки работают отдельно.</p>
        </>
      ) : (
        <Button type="button" variant="secondary" onClick={() => onCard('create')}>Создать карточку записи</Button>
      )}
      {open && chain && onWorkflow ? <BuilderV2WorkflowEditor app={app} workflow={action.flow} itemContext tables={tables} onSave={onWorkflow} onClose={() => setOpen(false)} /> : null}
    </section>
  )
}
