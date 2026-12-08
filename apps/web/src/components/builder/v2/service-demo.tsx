'use client'
import { useEffect, useState } from 'react'
import { fieldTimeZone, instantToWallClock, wallClockToInstant, type Field } from '@tableapp/schema'
import { canOpenAppV2Screen, type AppV2Actor, type AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { MESSAGES_SCREEN, withV2MessagesNav } from '@/lib/builder-v2-messages'
import { projectServiceRows } from '@/lib/service-persist'
import { templateExample } from '@/lib/templates/presentation'
import { buildServiceV2App } from '@/lib/templates/service-v2'
import { serviceConversationShotDraftFiles, serviceConversationShotPage } from '@/components/runtime/service-conversation-shot'
import { servicePortraitUrl } from '@/lib/templates/service-portraits'
import { BuilderV2AppFrame, BuilderV2Theme } from './app-frame'
import { PublishedV2Context, type PublishedV2Transport } from './published-context'
import { ServiceRowsContext, type ServiceConversationShot, type ServiceOpen } from './service-screens'
import { AppV2Renderer } from './view'

export function serviceTemplateDemoModel(example = templateExample('service')) {
  const app = buildServiceV2App(example.built, { id: example.app.id, workspaceId: example.app.workspaceId, name: 'Сервисный центр', slug: 'service-demo', email: 'sergey@service-demo.ru' })
  const kit = app.service!
  const tables: BuilderV2Table[] = example.built.tables.map(table => ({
    ...table, views: [], primaryFieldId: table.primaryFieldId,
    fields: example.built.fields.filter(field => field.tableId === table.id).map(field => ({
      id: field.id, name: field.name, type: field.type as Field['type'],
      ...(['date', 'datetime'].includes(field.type) ? { timeZone: fieldTimeZone(field as unknown as Field) } : {}),
      ...(field.type === 'relation' ? { relationTableId: String((field.options as { tableId?: string }).tableId ?? '') } : {}),
      ...(field.options.choices ? { choices: field.options.choices as { id: string; name: string; color?: string }[] } : {}),
    })),
  }))
  const rows = example.rows.map(row => {
    const values = { ...row.data }
    if (row.tableId === kit.mastersTableId && kit.master.photo) {
      const url = servicePortraitUrl(values[kit.master.name])
      if (url) values[kit.master.photo] = url
    }
    return { id: row.id, tableId: row.tableId, values } as AppV2Record
  })
  return { app, tables, rows }
}

type DemoWho = 'sergey' | 'andrey' | 'petrov' | 'sidorova' | 'kim' | 'gusev' | 'orlov'

function demoNowMs(at = new Date()) {
  const wall = instantToWallClock(at, 'Europe/Moscow')
  if (!wall) return at.getTime()
  const [year, month, day] = wall.date.split('-').map(Number) as [number, number, number]
  return wallClockToInstant({ year, month, day, hour: 12, minute: 0, second: 0 }, 'Europe/Moscow').getTime()
}

/** Repair pages use service-specific ConversationPanel fixtures (not support demo copy). */
function conversationShotFor(_view: string, staff: boolean): ServiceConversationShot {
  return {
    preview: serviceConversationShotPage(staff),
    previewFiles: staff ? serviceConversationShotDraftFiles : [],
    previewAlert: null,
  }
}

function goalFor(model: ReturnType<typeof serviceTemplateDemoModel>, view: string) {
  const kit = model.app.service!
  const repair = (number: string) => model.rows.find(row => row.tableId === kit.repairsTableId && row.values[kit.repair.number] === number)
  const base = { who: 'andrey' as DemoWho, open: null as ServiceOpen, conversationShot: undefined as ServiceConversationShot | undefined }
  const bare = view.replace(/:files$/, '').replace(/-files$/, '')
  if (view === 'client' || view === 'cabinet') return { ...base, who: 'sidorova' as const, screenId: kit.clientListScreenId, recordId: undefined, open: null }
  /** Both sections empty — kit EmptyState + Russian client name in the sidebar. */
  if (view === 'client-empty') return { ...base, who: 'orlov' as const, screenId: kit.clientListScreenId, recordId: undefined, open: null }
  if (bare === 'client-repair' || view === 'client-repair-files') return { ...base, who: 'sidorova' as const, screenId: kit.clientRepairScreenId, recordId: repair('РМ-1042')?.id, open: null, conversationShot: conversationShotFor(view, false) }
  if (view === 'dashboard') return { ...base, who: 'sergey' as const, screenId: kit.dashboardScreenId, recordId: undefined, open: null }
  if (view === 'clients') return { ...base, who: 'sergey' as const, screenId: kit.clientsScreenId, recordId: undefined, open: null }
  if (view === 'client-card') {
    const client = model.rows.find(row => row.tableId === kit.clientsTableId && row.values[kit.client.email] === 'm.sidorova@yandex.ru')
    return { ...base, who: 'sergey' as const, screenId: kit.clientScreenId, recordId: client?.id, open: null }
  }
  if (view === 'masters') return { ...base, who: 'sergey' as const, screenId: kit.mastersScreenId, recordId: undefined, open: null }
  if (view === 'create') return { ...base, who: 'andrey' as const, screenId: kit.repairsScreenId, recordId: undefined, open: 'create' as const }
  if (bare === 'repair' || view === 'repair-files' || view === 'note' || view === 'assign' || view === 'reply') {
    return {
      ...base,
      screenId: kit.repairScreenId,
      recordId: repair('РМ-1042')?.id,
      open: view === 'assign' ? 'assign' as const : view === 'reply' ? 'reply' as const : view === 'note' ? 'note' as const : null,
      conversationShot: conversationShotFor(view, true),
    }
  }
  if (view === 'repair-ready') return { ...base, screenId: kit.repairScreenId, recordId: repair('РМ-1039')?.id, open: null, conversationShot: conversationShotFor(view, true) }
  if (view === 'repair-parts') return { ...base, who: 'sergey' as const, screenId: kit.repairScreenId, recordId: repair('РМ-1041')?.id, open: null, conversationShot: conversationShotFor(view, true) }
  return { ...base, screenId: kit.repairsScreenId, recordId: undefined, open: null }
}

function actorFor(who: DemoWho): AppV2Actor {
  if (who === 'petrov') return { authenticated: true, id: 'demo_petrov', roleIds: ['client'], email: 'a.petrov@mail.ru', name: 'Алексей Петров', company: '' }
  if (who === 'sidorova') return { authenticated: true, id: 'demo_sidorova', roleIds: ['client'], email: 'm.sidorova@yandex.ru', name: 'Мария Сидорова', company: '' }
  if (who === 'kim') return { authenticated: true, id: 'demo_kim', roleIds: ['client'], email: 'm.kim@inbox.ru', name: 'Михаил Ким', company: '' }
  if (who === 'gusev') return { authenticated: true, id: 'demo_gusev', roleIds: ['client'], email: 'a.gusev@mail.ru', name: 'Антон Гусев', company: '' }
  if (who === 'orlov') return { authenticated: true, id: 'demo_orlov', roleIds: ['client'], email: 'i.orlov@mail.ru', name: 'Игорь Орлов', company: '' }
  if (who === 'sergey') return { authenticated: true, id: 'demo_sergey', roleIds: ['owner'], email: 'sergey@service-demo.ru', name: 'Сергей Волков', company: '' }
  return { authenticated: true, id: 'demo_andrey', roleIds: ['staff'], email: 'andrey@service-demo.ru', name: 'Андрей Морозов', company: '' }
}

function accountProfileFor(who: DemoWho, actor: AppV2Actor) {
  if (who === 'sergey') return { name: actor.name || 'Сергей Волков', role: 'Владелец' }
  if (who === 'andrey') return { name: actor.name || 'Андрей Морозов', role: 'Сотрудник' }
  return { name: actor.name || actor.email || 'Клиент', role: 'Клиент' }
}

export function ServiceDemo({ view = 'repairs', bare = false, scheme, phone = false }: { view?: string; bare?: boolean; scheme?: 'light'; phone?: boolean }) {
  const [model, setModel] = useState<ReturnType<typeof serviceTemplateDemoModel> | null>(null)
  const [rows, setRows] = useState<AppV2Record[]>([])
  const [screenId, setScreenId] = useState('')
  const [recordId, setRecordId] = useState<string | undefined>()
  const [who, setWho] = useState<DemoWho>('andrey')
  const [open, setOpen] = useState<ServiceOpen>(null)
  const [conversationShot, setConversationShot] = useState<ServiceConversationShot | undefined>()
  useEffect(() => { setModel(serviceTemplateDemoModel()) }, [])
  useEffect(() => {
    if (!model) return
    const shotView = view === 'repair:files' ? 'repair-files' : view === 'client-repair:files' ? 'client-repair-files' : view
    const goal = goalFor(model, shotView)
    const actor = actorFor(goal.who)
    setWho(goal.who)
    setScreenId(goal.screenId)
    setRecordId(goal.recordId)
    setOpen(goal.open)
    setConversationShot(goal.conversationShot)
    setRows(goal.who === 'petrov' || goal.who === 'sidorova' || goal.who === 'kim' || goal.who === 'gusev' || goal.who === 'orlov' ? projectServiceRows(model.app, actor, model.rows) : model.rows)
  }, [model, view])
  if (!model?.app.service || !screenId) return <div data-service-root data-service-screen="loading" />
  const themed = scheme ? { ...model.app, theme: { ...model.app.theme, scheme: 'light' as const } } : model.app
  const actor = actorFor(who)
  const withMessages = withV2MessagesNav(themed, actor)
  const visible = { ...withMessages, screens: withMessages.screens.filter(screen => screen.id === MESSAGES_SCREEN || canOpenAppV2Screen(themed, actor, screen.id)) }
  const navigate = (id: string, rowId?: string) => { setScreenId(id); setRecordId(rowId); setOpen(null) }
  const transport: PublishedV2Transport = {
    slug: themed.slug,
    revision: 'demo',
    actor,
    readData: async () => ({ ok: false, error: 'Демо' }),
    readRecord: async () => ({ ok: false, error: 'Демо' }),
    inspectForm: async () => ({ ok: false, error: 'Демо' }),
    submitForm: async () => ({ ok: false, error: 'Демо' }),
    inspectButton: async () => ({ ok: false, error: 'Демо' }),
    submitButton: async () => ({ ok: false, error: 'Демо' }),
    inspectDelete: async () => ({ ok: false, error: 'Демо' }),
    submitDelete: async () => ({ ok: false, error: 'Демо' }),
    navigate,
    back: id => navigate(id),
    refresh: () => {},
    tableName: () => '',
    buttonState: () => undefined,
  }
  return <BuilderV2Theme app={themed}><PublishedV2Context value={transport}><ServiceRowsContext value={{ rows, setRows, open, now: demoNowMs(), sample: true, conversationShot }}>
    <div data-service-root data-service-screen={view} data-preview-screen={screenId} data-conversation-files={conversationShot ? '1' : undefined}>
      <BuilderV2AppFrame app={visible} screenId={screenId} title="" phone={phone} deviceMode={phone ? 'phone' : 'auto'} fullScreen={bare} scrollKey={bare ? undefined : screenId} onNavigate={navigate} accountProfile={accountProfileFor(who, actor)}>
        <AppV2Renderer live app={visible} tables={model.tables} actor={actor} screenId={screenId} record={rows.find(row => row.id === recordId)} onNavigate={navigate} />
      </BuilderV2AppFrame>
    </div>
  </ServiceRowsContext></PublishedV2Context></BuilderV2Theme>
}
