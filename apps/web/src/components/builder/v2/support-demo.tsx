'use client'
import { useEffect, useRef, useState } from 'react'
import { fieldTimeZone, instantToWallClock, wallClockToInstant, type Field } from '@tableapp/schema'
import { canOpenAppV2Screen, type AppV2Actor, type AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { projectSupportRows } from '@/lib/support-persist'
import { templateExample } from '@/lib/templates/presentation'
import { expandSupportLargeTeam } from '@/lib/templates/support-large-team'
import { supportPortraitUrl } from '@/lib/templates/support-portraits'
import { buildSupportV2App } from '@/lib/templates/support-v2'
import { conversationShotAlert, conversationShotDraftFiles, conversationShotPage } from '@/components/runtime/conversation-shot'
import { TemplateDemoStage } from '@/components/marketing/template-demo-stage'
import { IconDeviceDesktop, IconDeviceMobile } from '@tabler/icons-react'
import stageStyles from '@/components/marketing/template-demo-stage.module.css'
import { BuilderV2AppFrame, BuilderV2Theme } from './app-frame'
import { SupportRowsContext, type SupportConversationShot, type SupportOpen } from './support-screens'
import { AppV2Renderer } from './view'

export function supportTemplateDemoModel(example = templateExample('podderzhka'), team: 'small' | 'large' = 'small') {
  const app = buildSupportV2App(example.built, { id: example.app.id, workspaceId: example.app.workspaceId, name: 'Обращения и поддержка', slug: 'podderzhka-demo', email: 'marina@podderzhka-demo.ru' })
  const kit = app.support!
  const tables: BuilderV2Table[] = example.built.tables.map(table => ({
    ...table, views: [], primaryFieldId: table.primaryFieldId,
    fields: example.built.fields.filter(field => field.tableId === table.id).map(field => ({
      id: field.id, name: field.name, type: field.type as Field['type'],
      ...(['date', 'datetime'].includes(field.type) ? { timeZone: fieldTimeZone(field as unknown as Field) } : {}),
      ...(field.type === 'relation' ? { relationTableId: String((field.options as { tableId?: string }).tableId ?? '') } : {}),
      ...(field.options.choices ? { choices: field.options.choices as { id: string; name: string; color?: string }[] } : {}),
    })),
  }))
  let rows = example.rows.map(row => {
    const values = { ...row.data }
    if (row.tableId === kit.operatorsTableId && kit.operator.photo) {
      const url = supportPortraitUrl(values[kit.operator.name])
      if (url) values[kit.operator.photo] = url
    }
    return { id: row.id, tableId: row.tableId, values } as AppV2Record
  })
  if (team === 'large') rows = expandSupportLargeTeam({ kit, tables, rows })
  return { app, tables, rows }
}

type DemoWho = 'anna' | 'irina' | 'marina' | 'petr'

function demoNowMs(at = new Date()) {
  const wall = instantToWallClock(at, 'Europe/Moscow')
  if (!wall) return at.getTime()
  const [year, month, day] = wall.date.split('-').map(Number) as [number, number, number]
  return wallClockToInstant({ year, month, day, hour: 12, minute: 0, second: 0 }, 'Europe/Moscow').getTime()
}

/** Ticket pages always use ConversationPanel so attachments stay on the real composer. */
function conversationShotFor(_view: string, staff: boolean): SupportConversationShot {
  return {
    preview: conversationShotPage(staff),
    previewFiles: staff ? conversationShotDraftFiles : [],
    previewAlert: staff ? conversationShotAlert : null,
  }
}

function goalFor(model: ReturnType<typeof supportTemplateDemoModel>, view: string) {
  const kit = model.app.support!
  const ticket = (number: string) => model.rows.find(row => row.tableId === kit.ticketsTableId && row.values[kit.ticket.number] === number)
  const base = { who: 'anna' as DemoWho, open: null as SupportOpen, previewClient: undefined as string | undefined, previewMenuOpen: false, conversationShot: undefined as SupportConversationShot | undefined }
  const bare = view.replace(/:files$/, '').replace(/-files$/, '')
  if (view === 'client' || view === 'create') return { ...base, who: 'irina' as const, screenId: kit.clientListScreenId, recordId: undefined, open: view === 'create' ? 'create' as const : null }
  if (view === 'client-preview') return { ...base, who: 'anna' as const, screenId: kit.clientListScreenId, recordId: undefined, open: null, previewClient: 'i.petrova@mail.ru', previewMenuOpen: false }
  if (bare === 'client-ticket' || view === 'client-ticket-files') return { ...base, who: 'petr' as const, screenId: kit.clientTicketScreenId, recordId: ticket('ОБР-1042')?.id, open: null, conversationShot: conversationShotFor(view, false) }
  if (view === 'client-waiting') return { ...base, who: 'petr' as const, screenId: kit.clientTicketScreenId, recordId: ticket('ОБР-1033')?.id, open: null, conversationShot: conversationShotFor(view, false) }
  if (view === 'settings') return { ...base, who: 'marina' as const, screenId: kit.settingsScreenId, recordId: undefined, open: null }
  // Same desk actor on Главная / Команда / Клиенты so desktop nav tabs stay identical across pages.
  if (view === 'dashboard') return { ...base, who: 'marina' as const, screenId: kit.dashboardScreenId ?? kit.queueScreenId, recordId: undefined, open: null }
  if (view === 'team') return { ...base, who: 'marina' as const, screenId: kit.teamScreenId ?? kit.dashboardScreenId ?? kit.queueScreenId, recordId: undefined, open: null }
  if (view === 'clients') return { ...base, who: 'marina' as const, screenId: kit.clientsScreenId, recordId: undefined, open: null }
  if (view === 'client-card') {
    const client = model.rows.find(row => row.tableId === kit.clientsTableId && row.values[kit.client.email] === 'i.petrova@mail.ru')
    return { ...base, screenId: kit.clientScreenId ?? kit.clientsScreenId, recordId: client?.id, open: null }
  }
  if (bare === 'ticket' || view === 'ticket-files' || view === 'note' || view === 'assign' || view === 'reply') {
    return {
      ...base,
      screenId: kit.ticketScreenId,
      recordId: ticket('ОБР-1042')?.id,
      open: view === 'assign' ? 'assign' as const : view === 'reply' ? 'reply' as const : view === 'note' ? 'note' as const : null,
      conversationShot: conversationShotFor(view, true),
    }
  }
  return { ...base, screenId: kit.queueScreenId, recordId: undefined, open: null }
}

function actorFor(who: DemoWho): AppV2Actor {
  if (who === 'irina') return { authenticated: true, id: 'demo_irina', roleIds: ['client'], email: 'i.petrova@mail.ru', name: 'Ирина Петрова', company: '' }
  if (who === 'petr') return { authenticated: true, id: 'demo_petr', roleIds: ['client'], email: 'p.orlov@yandex.ru', name: 'Пётр Орлов', company: '' }
  if (who === 'marina') return { authenticated: true, id: 'demo_marina', roleIds: ['owner'], email: 'marina@podderzhka-demo.ru', name: 'Марина Соколова', company: '' }
  return { authenticated: true, id: 'demo_anna', roleIds: ['staff'], email: 'anna@podderzhka-demo.ru', name: 'Анна Волкова', company: '' }
}

export function SupportDemo({ view = 'queue', bare = false, scheme, phone = false, team = 'small' }: { view?: string; bare?: boolean; scheme?: 'light'; phone?: boolean; team?: 'small' | 'large' }) {
  const [model, setModel] = useState<ReturnType<typeof supportTemplateDemoModel> | null>(null)
  const [rows, setRows] = useState<AppV2Record[]>([])
  const [screenId, setScreenId] = useState('')
  const [recordId, setRecordId] = useState<string | undefined>()
  const [who, setWho] = useState<DemoWho>('anna')
  const [open, setOpen] = useState<SupportOpen>(null)
  const [previewClient, setPreviewClient] = useState<string | undefined>()
  const [previewMenuOpen, setPreviewMenuOpen] = useState(false)
  const [conversationShot, setConversationShot] = useState<SupportConversationShot | undefined>()
  const [mobile, setMobile] = useState(phone)
  const [reset, setReset] = useState(0)
  const queueFocus = useRef<import('@/lib/support-logic').SupportQueueFocus | null>(null)
  const previewFocus = useRef<string | null>(null)
  useEffect(() => { setModel(supportTemplateDemoModel(undefined, team)) }, [team, reset])
  useEffect(() => {
    if (!model) return
    const [baseView, ticketsView] = view.split(':')
    const shotView = view === 'ticket:files' ? 'ticket-files'
      : view === 'client-ticket:files' ? 'client-ticket-files'
      : view
    const goal = goalFor(model, shotView.includes('files') ? shotView : (baseView || view))
    const actor = actorFor(goal.who)
    setWho(goal.who)
    setScreenId(goal.screenId)
    setRecordId(goal.recordId)
    setOpen(goal.open)
    setPreviewClient(goal.previewClient)
    setPreviewMenuOpen(goal.previewMenuOpen)
    setConversationShot(goal.conversationShot)
    if (ticketsView === 'hot' || ticketsView === 'mine' || ticketsView === 'unassigned' || ticketsView === 'waiting' || ticketsView === 'closed' || ticketsView === 'open') {
      queueFocus.current = { view: ticketsView }
    } else if ((baseView || view) === 'queue') {
      queueFocus.current = { view: 'open' }
    }
    setRows(goal.who === 'irina' || goal.who === 'petr' ? projectSupportRows(model.app, actor, model.rows) : model.rows)
  }, [model, view])
  if (!model?.app.support || !screenId) return <div data-support-root data-support-screen="loading" />
  const themed = scheme ? { ...model.app, theme: { ...model.app.theme, scheme: 'light' as const } } : model.app
  const actor = actorFor(who)
  const visible = { ...themed, screens: themed.screens.filter(screen => canOpenAppV2Screen(themed, actor, screen.id)) }
  const navigate = (id: string, rowId?: string) => { setScreenId(id); setRecordId(rowId); setOpen(null) }
  const frame = <BuilderV2Theme app={themed}><SupportRowsContext value={{ rows, setRows, open, now: demoNowMs(), sample: true, queueFocus, previewClient, previewMenuOpen, previewFocus, conversationShot }}>
    <div data-support-root data-support-screen={view} data-preview-screen={screenId} data-team-size={team} data-conversation-files={conversationShot ? '1' : undefined}>
      <BuilderV2AppFrame app={visible} screenId={screenId} title="" phone={bare && mobile} deviceMode={mobile ? 'phone' : 'auto'} fullScreen={bare} scrollKey={bare ? undefined : screenId} onNavigate={navigate}>
        <AppV2Renderer live app={visible} tables={model.tables} actor={actor} screenId={screenId} record={rows.find(row => row.id === recordId)} onNavigate={navigate} />
      </BuilderV2AppFrame>
    </div>
  </SupportRowsContext></BuilderV2Theme>
  if (bare) return frame
  return <TemplateDemoStage phone={mobile} controls={<>
    <button type="button" onClick={() => setReset(value => value + 1)}>Начать заново</button>
    <div className={stageStyles.devices} role="group" aria-label="Размер экрана">
      <button type="button" aria-label="Компьютер" aria-pressed={!mobile} onClick={() => setMobile(false)}><IconDeviceDesktop size={19} stroke={1.75} aria-hidden /></button>
      <button type="button" aria-label="Телефон" aria-pressed={mobile} onClick={() => setMobile(true)}><IconDeviceMobile size={19} stroke={1.75} aria-hidden /></button>
    </div>
  </>} note="Учебные обращения. Ответы и статусы сохраняются только на этой странице.">{frame}</TemplateDemoStage>
}
