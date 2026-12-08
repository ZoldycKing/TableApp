'use client'
import { useEffect, useState } from 'react'
import { fieldTimeZone, type Field } from '@tableapp/schema'
import { canOpenAppV2Screen, type AppV2Actor, type AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { templateExample } from '@/lib/templates/presentation'
import { buildCrmV2App } from '@/lib/templates/crm-v2'
import { BuilderV2AppFrame, BuilderV2Theme } from './app-frame'
import { demoPublishedTransport } from './demo-transport'
import { PublishedV2Context } from './published-context'
import { AppV2Renderer } from './view'

export function crmTemplateDemoModel(example = templateExample('crm')) {
  const app = buildCrmV2App(example.built, {
    id: example.app.id,
    workspaceId: example.app.workspaceId,
    name: 'Сделки и клиенты',
    slug: 'crm-demo',
    email: 'owner@crm-demo.ru',
  })
  const tables: BuilderV2Table[] = example.built.tables.map(table => ({
    ...table,
    views: [],
    primaryFieldId: table.primaryFieldId,
    fields: example.built.fields.filter(field => field.tableId === table.id).map(field => ({
      id: field.id,
      name: field.name,
      type: field.type as Field['type'],
      ...(['date', 'datetime'].includes(field.type) ? { timeZone: fieldTimeZone(field as unknown as Field) } : {}),
      ...(field.type === 'relation' ? { relationTableId: String((field.options as { tableId?: string }).tableId ?? '') } : {}),
      ...(field.options.choices ? { choices: field.options.choices as { id: string; name: string; color?: string }[] } : {}),
    })),
  }))
  const rows = example.rows.map(row => ({ id: row.id, tableId: row.tableId, values: { ...row.data } }) as AppV2Record)
  return { app, tables, rows }
}

export function CrmDemo({ phone = false, bare = false }: { phone?: boolean; bare?: boolean }) {
  const [model, setModel] = useState<ReturnType<typeof crmTemplateDemoModel> | null>(null)
  const [screenId, setScreenId] = useState('')
  const [recordId, setRecordId] = useState<string | undefined>()
  useEffect(() => { setModel(crmTemplateDemoModel()) }, [])
  useEffect(() => {
    if (!model?.app.crm) return
    setScreenId(model.app.homeScreenId || model.app.crm.boardScreenId)
    setRecordId(undefined)
  }, [model])
  if (!model?.app.crm || !screenId) return <div data-crm-root data-preview-screen="loading" />
  const actor: AppV2Actor = {
    authenticated: true,
    id: 'demo_owner',
    roleIds: ['owner'],
    email: 'owner@crm-demo.ru',
    name: 'Владелец',
    company: '',
  }
  const visible = {
    ...model.app,
    screens: model.app.screens.filter(screen => canOpenAppV2Screen(model.app, actor, screen.id)),
  }
  const navigate = (id: string, rowId?: string) => { setScreenId(id); setRecordId(rowId) }
  const transport = demoPublishedTransport({
    app: visible,
    actor,
    tables: model.tables,
    rows: () => model.rows,
    navigate,
  })
  return (
    <BuilderV2Theme app={model.app}>
      <PublishedV2Context value={transport}>
        <div data-crm-root data-preview-screen={screenId}>
          <BuilderV2AppFrame
            app={visible}
            screenId={screenId}
            title=""
            phone={phone}
            deviceMode={phone ? 'phone' : 'auto'}
            fullScreen={bare}
            scrollKey={bare ? undefined : screenId}
            onNavigate={navigate}
          >
            <AppV2Renderer
              live
              app={visible}
              tables={model.tables}
              actor={actor}
              screenId={screenId}
              record={model.rows.find(row => row.id === recordId)}
              onNavigate={navigate}
            />
          </BuilderV2AppFrame>
        </div>
      </PublishedV2Context>
    </BuilderV2Theme>
  )
}
