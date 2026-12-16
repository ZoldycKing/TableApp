import { z } from 'zod'
import { appThemeSchema, bookingConfigSchema, SLUG_PATTERN } from '../app'
import { appV2TeamCalendarShape } from './team-calendar'
import { appV2BindingSchema, appV2ConditionSchema, appV2IdSchema as id, type AppV2Binding, type AppV2Condition } from './values'
import { APP_MARK_VALUES } from './marks'

export const appV2AudienceSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('public') }),
  z.strictObject({ kind: z.literal('roles'), roleIds: z.array(id).min(1).max(100) }),
])
export type AppV2Audience = z.infer<typeof appV2AudienceSchema>
const owner = z.strictObject({ fieldId: id, property: z.enum(['id', 'email', 'company']) })
const scope = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('all') }), z.strictObject({ kind: z.literal('owned'), ...owner.shape })])
export type AppV2RowScope = z.infer<typeof scope>
const fieldIds = z.array(id).min(1).max(500)
const grant = z.strictObject({
  audience: appV2AudienceSchema,
  read: z.strictObject({ fieldIds, rows: scope }).optional(),
  create: z.strictObject({ fieldIds, owner: owner.optional() }).optional(),
  update: z.strictObject({ fieldIds, rows: scope }).optional(),
  delete: z.strictObject({ rows: scope }).optional(),
}).superRefine((value, context) => {
  if (!value.read && !value.create && !value.update && !value.delete) context.addIssue({ code: 'custom', message: 'Укажите разрешённую операцию' })
  if (value.audience.kind === 'public' && (value.create || value.update || value.delete)) context.addIssue({ code: 'custom', message: 'Изменение данных требует входа и рабочей роли' })
})

const target = z.discriminatedUnion('kind', [z.strictObject({ kind: z.literal('current') }), z.strictObject({ kind: z.literal('result'), stepId: id })])
export type AppV2Target = z.infer<typeof target>
const values = z.record(id, appV2BindingSchema)
export const appV2InventoryOperationSchema = z.enum(['receipt', 'issue', 'write_off', 'transfer'])
export type AppV2InventoryOperation = z.infer<typeof appV2InventoryOperationSchema>
export type AppV2Step = { id: string } & (
  | { type: 'create_row'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'place_shop_order'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'record_inventory_movement'; operation: AppV2InventoryOperation; values: Record<string, AppV2Binding> }
  | { type: 'create_purchase_order'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'update_purchase_order'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'order_purchase_order' }
  | { type: 'receive_purchase_order' }
  | { type: 'cancel_purchase_order' }
  | { type: 'create_inventory_count'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'update_inventory_count'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'post_inventory_count' }
  | { type: 'cancel_inventory_count' }
  | { type: 'create_reorder_orders'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'create_flower_receipt'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'create_flower_writeoff'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'create_flower_bouquet'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'update_flower_bouquet'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'create_flower_sale'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'place_flower_order'; tableId: string; values: Record<string, AppV2Binding> }
  | { type: 'update_row'; tableId: string; target: AppV2Target; values: Record<string, AppV2Binding> }
  | { type: 'delete_row'; tableId: string; target: AppV2Target; confirm: boolean }
  | { type: 'require'; condition: AppV2Condition; message: string }
  | { type: 'branch'; condition: AppV2Condition; then: AppV2Step[]; else: AppV2Step[] }
  | { type: 'open_screen'; screenId: string; record: AppV2Target | null }
  | { type: 'notify'; message: AppV2Binding }
  | { type: 'open_url' | 'copy_value'; value: AppV2Binding }
  | { type: 'go_back' }
)
export const appV2StepSchema: z.ZodType<AppV2Step> = z.lazy(() => z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('create_row'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('place_shop_order'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('record_inventory_movement'), operation: appV2InventoryOperationSchema, values }),
  z.strictObject({ id, type: z.literal('create_purchase_order'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('update_purchase_order'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('order_purchase_order') }),
  z.strictObject({ id, type: z.literal('receive_purchase_order') }),
  z.strictObject({ id, type: z.literal('cancel_purchase_order') }),
  z.strictObject({ id, type: z.literal('create_inventory_count'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('update_inventory_count'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('post_inventory_count') }),
  z.strictObject({ id, type: z.literal('cancel_inventory_count') }),
  z.strictObject({ id, type: z.literal('create_reorder_orders'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('create_flower_receipt'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('create_flower_writeoff'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('create_flower_bouquet'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('update_flower_bouquet'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('create_flower_sale'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('place_flower_order'), tableId: id, values }),
  z.strictObject({ id, type: z.literal('update_row'), tableId: id, target, values }),
  z.strictObject({ id, type: z.literal('delete_row'), tableId: id, target, confirm: z.boolean() }),
  z.strictObject({ id, type: z.literal('require'), condition: appV2ConditionSchema, message: z.string().min(1).max(500) }),
  z.strictObject({ id, type: z.literal('branch'), condition: appV2ConditionSchema, then: z.array(appV2StepSchema).max(100), else: z.array(appV2StepSchema).max(100) }),
  z.strictObject({ id, type: z.literal('open_screen'), screenId: id, record: target.nullable() }),
  z.strictObject({ id, type: z.literal('notify'), message: appV2BindingSchema }),
  z.strictObject({ id, type: z.enum(['open_url', 'copy_value']), value: appV2BindingSchema }),
  z.strictObject({ id, type: z.literal('go_back') }),
]))
const flow = z.strictObject({ id, name: z.string().min(1).max(100), input: z.strictObject({ rowTableId: id.nullable(), formId: id.nullable(), screenTableId: id.nullable().optional() }), steps: z.array(appV2StepSchema).min(1).max(100) })

const base = { id, name: z.string().max(120), visibleTo: appV2AudienceSchema.nullable().default(null), visibleWhen: appV2ConditionSchema.nullable().default(null) }
export const appV2BusinessOperationSchema = z.enum([
  'inventory_items', 'inventory_receipt', 'inventory_issue', 'inventory_writeOff', 'inventory_returnIn', 'inventory_returnOut', 'inventory_stocktake',
  'production_run', 'production_movement', 'booking_create',
])
export type AppV2BusinessOperation = z.infer<typeof appV2BusinessOperationSchema>
/** Normalized tree: ordered child identifiers keep the shape finite even for invalid input. */
export const appV2NodeSchema = z.discriminatedUnion('type', [
  z.strictObject({ ...base, type: z.literal('team_calendar'), ...appV2TeamCalendarShape }),
  z.strictObject({ ...base, type: z.literal('heading'), value: appV2BindingSchema, size: z.enum(['s', 'm', 'l']).default('m') }),
  z.strictObject({ ...base, type: z.literal('text'), value: appV2BindingSchema }),
  z.strictObject({ ...base, type: z.literal('image'), value: appV2BindingSchema, alt: z.string().max(200) }),
  z.strictObject({ ...base, type: z.literal('video'), value: appV2BindingSchema, caption: z.string().max(200) }),
  z.strictObject({ ...base, type: z.literal('gallery'), value: appV2BindingSchema, caption: z.string().max(200), columns: z.number().int().min(2).max(4) }),
  z.strictObject({ ...base, type: z.literal('files'), value: appV2BindingSchema, caption: z.string().max(200) }),
  z.strictObject({ ...base, type: z.literal('field'), value: appV2BindingSchema, label: z.string().max(120) }),
  z.strictObject({ ...base, type: z.literal('profile'), title: appV2BindingSchema, subtitle: appV2BindingSchema.nullable(), image: appV2BindingSchema.nullable(), contacts: z.array(z.strictObject({ label: z.string().max(80), kind: z.enum(['phone', 'email', 'text']), value: appV2BindingSchema })).max(8), childIds: z.array(id).max(100) }),
  z.strictObject({ ...base, type: z.literal('button'), label: z.string().min(1).max(100), variant: z.enum(['primary', 'secondary', 'danger']).default('primary'), events: z.strictObject({ press: id.nullable() }) }),
  /** Оплата ЮKassa: кнопка на карточке записи (C2). */
  z.strictObject({
    ...base,
    type: z.literal('pay'),
    label: z.string().min(1).max(100).default('Оплатить'),
    amount: z.discriminatedUnion('kind', [
      z.strictObject({ kind: z.literal('field'), fieldId: id }),
      z.strictObject({ kind: z.literal('fixed'), rubles: z.number().positive().max(50_000_000) }),
    ]),
    mode: z.enum(['full', 'prepay_percent', 'prepay_fixed']).default('full'),
    prepayPercent: z.number().int().min(1).max(99).optional(),
    prepayFixedRubles: z.number().positive().max(50_000_000).optional(),
    descriptionTemplate: z.string().min(1).max(250).default('Оплата «{{title}}»'),
  }),
  z.strictObject({ ...base, type: z.literal('business'), target: z.strictObject({ appId: id, operation: appV2BusinessOperationSchema }).nullable() }),
  z.strictObject({ ...base, type: z.literal('divider') }),
  z.strictObject({ ...base, type: z.literal('group'), appearance: z.enum(['plain', 'card']).default('plain'), childIds: z.array(id).max(500) }),
  z.strictObject({ ...base, type: z.literal('columns'), columns: z.number().int().min(1).max(4), childIds: z.array(id).max(500) }),
  z.strictObject({ ...base, type: z.literal('collection'), sourceId: id, layout: z.enum(['list', 'cards', 'tiles', 'catalog', 'table', 'calendar', 'kanban', 'timeline', 'history']), listGroupFieldId: id.optional(), recordGroup: z.strictObject({ fieldId: id, amountFieldId: id.optional() }).optional(), dateFieldId:id.optional(),groupFieldId:id.optional(),statusFieldId:id.optional(),historyNoteFieldId:id.optional(),kanbanMoveRoleIds:z.array(id).min(1).max(100).optional(), titleFieldId: id, subtitleFieldId: id.nullable(), cardImageFieldId: id.optional(), cardDetailFieldId: id.optional(), itemIds: z.array(id).max(100), events: z.strictObject({ itemPress: id.nullable() }) }),
  z.strictObject({ ...base, type: z.literal('chart'), sourceId:id, chartType:z.enum(['bar','line','donut']), groupFieldId:id, operation:z.enum(['count','sum','avg']), fieldId:id.nullable(), dateGrouping:z.enum(['day','month']), limit:z.number().int().min(3).max(24) }),
  z.strictObject({ ...base, type: z.literal('metric'), sourceId: id, operation: z.enum(['count', 'sum', 'avg', 'min', 'max']), fieldId: id.nullable(), format: z.enum(['number', 'currency']).optional() }),
  z.strictObject({ ...base, type: z.literal('form'), tableId: id, mode: z.enum(['create', 'edit']), childIds: z.array(id).max(500), events: z.strictObject({ submit: id.nullable() }), submitLabel: z.string().min(1).max(100).optional() }),
  z.strictObject({ ...base, type: z.literal('input'), fieldId: id, label: z.string().max(120), required: z.boolean(), initialValue: appV2BindingSchema.nullable(), readOnly: z.boolean().optional() }),
])
export type AppV2Node = z.infer<typeof appV2NodeSchema>

export const appV2Schema = z.strictObject({
  formatVersion: z.literal(2),
  id, workspaceId: id, name: z.string().min(1).max(200), slug: z.string().regex(SLUG_PATTERN),
  purpose: z.enum(['personal', 'business']), theme: appThemeSchema,
  /** Record-bound Переписка: when enabled, new threads can start on client detail cards. */
  communications: z.strictObject({ enabled: z.boolean() }).optional(),
  appearance: z.strictObject({
    navigation: z.enum(['bottom', 'sidebar', 'tabs']), icon: z.string().min(1).max(64),
    /** Значок приложения без логотипа. null или отсутствует — подбирается автоматически. */
    mark: z.enum(APP_MARK_VALUES).nullable().optional(),
    density: z.enum(['regular', 'compact']).optional(),
    corners: z.enum(['rounded', 'subtle']).optional(),
    presentation: z.enum(['workspace', 'centered']).optional(),
  }).optional(),
  roles: z.array(z.strictObject({ id, name: z.string().min(1).max(40) })).max(100),
  authentication: z.strictObject({ mode: z.enum(['invite_only', 'verified_email']), defaultRoleId: id.nullable(), members: z.array(z.strictObject({ email: z.email(), roleIds: z.array(id).min(1).max(100), company: z.string().max(200) })).max(10_000) }),
  homeScreenId: id.nullable(),
  screens: z.array(z.strictObject({ id, name: z.string().min(1).max(120), menuLabel: z.string().max(120).optional(), icon: z.string().min(1).max(64), navigation: z.boolean(), audience: appV2AudienceSchema, contextTableId: id.nullable(), recordTitleFieldId: id.optional(), catalog: z.strictObject({ titleFieldId: id, imageFieldId: id.optional(), priceFieldId: id.optional(), descriptionFieldId: id.optional() }).optional(), rootIds: z.array(id).max(500), events: z.strictObject({ enter: id.nullable() }) })).max(100),
  nodes: z.array(appV2NodeSchema).max(2000),
  sources: z.array(z.strictObject({ id, tableId: id, screenTableId: id.nullable().optional(), viewId: id.nullable(), filter: appV2ConditionSchema.nullable(), sorts: z.array(z.strictObject({ fieldId: id, direction: z.enum(['asc', 'desc']) })).max(20), searchFieldIds: z.array(id).max(50), pageSize: z.number().int().min(1).max(100) })).max(200),
  workflows: z.array(flow).max(100),
  /** Presentation never grants data access. Missing grants always deny. */
  policy: z.strictObject({ tables: z.array(z.strictObject({ tableId: id, grants: z.array(grant).max(100) })).max(200), workflows: z.array(z.strictObject({ workflowId: id, audience: appV2AudienceSchema })).max(200) }),
  /** Native booking starter shares the existing atomic booking rules and editable v2 nodes. */
  booking: bookingConfigSchema.extend({
    catalogScreenId: id, serviceScreenId: id, mastersScreenId: id, masterScreenId: id,
    visitScreenId: id, clientScreenId: id, createFormId: id, rescheduleFormId: id, statusFormId: id,
    servicePhotoFieldId: id, serviceDescriptionFieldId: id,
    masterPhotoFieldId: id.optional(), masterDescriptionFieldId: id.optional(),
    cancelButtonId: id,
    periodScreenId: id.optional(),
    ownerCreateFormId: id.optional(),
    customersScreenId: id.optional(), customerScreenId: id.optional(), customerCreateFormId: id.optional(), customerEditFormId: id.optional(),
  }).optional(),
  /** Explicit shop bindings. Absent for every app that is not the installed catalogue. */
  shop: z.strictObject({
    catalogTableId: id, catalogViewId: id, catalogScreenId: id, detailScreenId: id, basketScreenId: id, ordersScreenId: id, orderScreenId: id, checkoutFormId: id,
    activeFieldId: id, productTitleFieldId: id, priceFieldId: id, imageFieldId: id.optional(), descriptionFieldId: id.optional(),
    /** Warehouse stock qty shown on the storefront; absent on older installs. */
    stockFieldId: id.optional(),
    /** Show the remaining quantity when stock is strictly below this threshold. */
    lowStockThreshold: z.number().int().min(1).max(1000000).optional(),
    /** Category for catalog tabs; absent on older installs that discover by field name. */
    categoryFieldId: id.optional(),
    ordersTableId: id, itemsTableId: id, emailFieldId: id, statusFieldId: id, assignmentFieldId: id,
    initialStatus: z.string().min(1).max(80), cancelStatus: z.string().min(1).max(80),
    cancellableStatuses: z.array(z.string().min(1).max(80)).min(1).max(20), terminalStatuses: z.array(z.string().min(1).max(80)).max(20),
    submissionFieldId: id, createdFieldId: id, cartFieldId: id, positionsFieldId: id, orderTitleFieldId: id, addressFieldId: id,
    itemNameFieldId: id, itemQtyFieldId: id, itemPriceFieldId: id, itemEmailFieldId: id, itemAssignmentFieldId: id, productFieldId: id,
  }).optional(),
  /** Explicit CRM bindings for the internal deals starter. Absent outside that install. */
  crm: z.strictObject({
    dealsTableId: id, clientsTableId: id,
    /** Append-only contact log for new installs only; absent on older drafts without the table. */
    contactsTableId: id.optional(),
    boardScreenId: id, dealScreenId: id, clientsScreenId: id, clientScreenId: id, calendarScreenId: id,
    createDealScreenId: id.optional(), createClientScreenId: id.optional(),
    createDealFormId: id, createClientFormId: id, contactFormId: id,
    /** Compact stage/due/sum editor; absent on older drafts that only had the journal form. */
    dealEditFormId: id.optional(),
    /** Pencil editor on the client card; absent on older drafts. */
    clientEditFormId: id.optional(),
    titleFieldId: id, stageFieldId: id, dueFieldId: id, noteFieldId: id, sumFieldId: id,
    clientRelationFieldId: id, assignmentFieldId: id, clientNameFieldId: id,
    clientTitleFieldId: id, clientPhoneFieldId: id, clientEmailFieldId: id, clientNoteFieldId: id,
    contactSummaryFieldId: id.optional(), contactLoggedAtFieldId: id.optional(),
    contactDealFieldId: id.optional(), contactClientFieldId: id.optional(), contactNextDueFieldId: id.optional(),
    initialStage: z.string().min(1).max(80),
    terminalStages: z.array(z.string().min(1).max(80)).max(20).optional(),
  }).optional(),
  /** Projects and tasks starter. Absent outside that install. */
  projects: z.strictObject({
    projectsTableId: id, tasksTableId: id, peopleTableId: id, clientsTableId: id, commentsTableId: id, eventsTableId: id, stagesTableId: id,
    /** Stage 2 tables. Absent on installs created before Gantt, time and templates. */
    timeTableId: id.optional(), linksTableId: id.optional(), templatesTableId: id.optional(), sharesTableId: id.optional(),
    mineScreenId: id, boardScreenId: id, projectsScreenId: id, projectScreenId: id, taskScreenId: id, peopleScreenId: id, clientsScreenId: id,
    /** Stage 2 screens. */
    ganttScreenId: id.optional(), workloadScreenId: id.optional(), templatesScreenId: id.optional(), clientScreenId: id.optional(),
    createTaskFormId: id, editTaskFormId: id, createProjectFormId: id, editProjectFormId: id, commentFormId: id,
    project: z.strictObject({
      title: id, client: id, owner: id, start: id, due: id, budget: id, status: id, progress: id,
    }),
    task: z.strictObject({
      title: id, project: id, assignee: id, assigneeEmail: id, due: id, priority: id, status: id,
      description: id, checklist: id, files: id, sort: id, parent: id, stage: id,
      /** Stage 2 task fields. */
      start: id.optional(), estimate: id.optional(), author: id.optional(), authorEmail: id.optional(), observers: id.optional(),
      seriesId: id.optional(), repeat: id.optional(), repeatUntil: id.optional(), repeatEvery: id.optional(),
    }),
    stage: z.strictObject({ title: id, project: id, start: id, end: id, goal: id, status: id }),
    person: z.strictObject({ name: id, email: id, phone: id, photo: id, role: id, active: id }),
    client: z.strictObject({ name: id, phone: id, email: id, note: id }),
    comment: z.strictObject({
      text: id, task: id, project: id, at: id, author: id, authorEmail: id, assigneeEmail: id, mentions: id,
      replyTo: id.optional(), editedAt: id.optional(), internal: id.optional(),
    }),
    event: z.strictObject({ text: id, project: id, task: id, at: id, kind: id, author: id, authorEmail: id, assigneeEmail: id }),
    time: z.strictObject({
      task: id, project: id, person: id, email: id, startedAt: id, endedAt: id, minutes: id, note: id,
    }).optional(),
    link: z.strictObject({ title: id, project: id, from: id, to: id }).optional(),
    template: z.strictObject({ name: id, payload: id, createdAt: id, author: id }).optional(),
    share: z.strictObject({ token: id, project: id, label: id, createdAt: id }).optional(),
    statuses: z.strictObject({ todo: id, doing: id, review: id, done: id }),
    priorities: z.strictObject({ low: id, medium: id, high: id, urgent: id }),
    projectStatuses: z.strictObject({ draft: id, active: id, paused: id, done: id, cancelled: id }),
    eventKinds: z.strictObject({ created: id, status: id, comment: id }),
    stageStatuses: z.strictObject({ planned: id, current: id, done: id }),
    repeats: z.strictObject({ none: id, daily: id, weekly: id, monthly: id, custom: id }).optional(),
    activeChoiceId: id,
  }).optional(),
  /** Field-service starter: dispatcher board, technician jobs, notes and completion. Absent outside that install. */
  dispatch: z.strictObject({
    jobsTableId: id, clientsTableId: id, mastersTableId: id, notesTableId: id,
    overviewScreenId: id, boardScreenId: id, jobScreenId: id, clientsScreenId: id, clientScreenId: id,
    technicianScreenId: id, mastersScreenId: id, calendarNodeId: id,
    createJobFormId: id, assignFormId: id, noteFormId: id, completeFormId: id,
    job: z.strictObject({
      what: id, client: id, clientName: id, phone: id, address: id, status: id, priority: id,
      master: id, masterEmail: id, technician: id, date: id, when: id, minutes: id,
      price: id, paid: id, photo: id, comment: id, report: id, signature: id,
      /** Stage 2. Absent on installs created before checklists, time and recurrence. */
      site: id.optional(), type: id.optional(), checklist: id.optional(),
      onSiteAt: id.optional(), doneAt: id.optional(), actualMinutes: id.optional(),
      seriesId: id.optional(), repeat: id.optional(), repeatUntil: id.optional(), repeatCount: id.optional(),
      works: id.optional(), materials: id.optional(),
      /** Acceptance / signature details. Absent on older installs. */
      signerName: id.optional(), signerPosition: id.optional(), signedAt: id.optional(),
      noClaims: id.optional(), claims: id.optional(),
      signatureRefused: id.optional(), refusalReason: id.optional(),
    }),
    client: z.strictObject({ name: id, phone: id, address: id, note: id, contact: id.optional() }),
    master: z.strictObject({ name: id, email: id, phone: id, photo: id, active: id }),
    note: z.strictObject({ text: id, job: id, at: id, author: id, authorEmail: id, masterEmail: id }),
    statuses: z.strictObject({ fresh: id, assigned: id, enRoute: id, onSite: id, done: id, cancelled: id }),
    priorities: z.strictObject({ low: id, normal: id, high: id, urgent: id }),
    activeChoiceId: id, inactiveChoiceId: id,
    /** Job-type checklist templates. Absent before stage 2. */
    typesTableId: id.optional(),
    progressFormId: id.optional(),
    billingFormId: id.optional(),
    repeatFormId: id.optional(),
  }).optional(),
  /** Support desk starter. Absent outside that install. Notes are a separate table with no client grant. */
  support: z.strictObject({
    ticketsTableId: id, clientsTableId: id, operatorsTableId: id, categoriesTableId: id, repliesTableId: id, notesTableId: id,
    eventsTableId: id.optional(), slaTableId: id.optional(),
    queueScreenId: id, ticketScreenId: id, clientListScreenId: id, clientTicketScreenId: id, clientsScreenId: id, settingsScreenId: id,
    dashboardScreenId: id.optional(), boardScreenId: id.optional(), clientScreenId: id.optional(), teamScreenId: id.optional(),
    createFormId: id, operatorCreateFormId: id, replyFormId: id, noteFormId: id, assignFormId: id, categoryFormId: id,
    ticket: z.strictObject({
      number: id, subject: id, description: id, client: id, clientName: id, clientEmail: id,
      assignee: id, assigneeEmail: id, priority: id, category: id, status: id, deadline: id, createdAt: id, updatedAt: id,
      line: id.optional(),
    }),
    client: z.strictObject({ name: id, email: id, phone: id, company: id, note: id }),
    operator: z.strictObject({ name: id, email: id, phone: id, photo: id.optional(), role: id, active: id, line: id.optional() }),
    category: z.strictObject({ name: id, description: id, active: id }),
    reply: z.strictObject({ text: id, ticket: id, at: id, author: id, authorEmail: id, clientEmail: id }),
    note: z.strictObject({ text: id, ticket: id, at: id, author: id, authorEmail: id }),
    event: z.strictObject({ ticket: id, kind: id, at: id, priority: id, status: id, actorEmail: id }).optional(),
    slaFields: z.strictObject({
      urgentFirst: id, highFirst: id, normalFirst: id, lowFirst: id,
      urgentResolve: id, highResolve: id, normalResolve: id, lowResolve: id,
      riskMinutes: id,
    }).optional(),
    /** Calendar hours, 24/7. Absent on apps installed before norms. */
    sla: z.strictObject({
      calendarHours: z.literal(true),
      riskMinutes: z.number().int().positive().max(7 * 24 * 60),
      firstResponseMinutes: z.strictObject({ urgent: z.number().int().positive(), high: z.number().int().positive(), normal: z.number().int().positive(), low: z.number().int().positive() }),
      resolutionMinutes: z.strictObject({ urgent: z.number().int().positive(), high: z.number().int().positive(), normal: z.number().int().positive(), low: z.number().int().positive() }),
    }).optional(),
    statuses: z.strictObject({ fresh: id, progress: id, waiting: id, resolved: id, closed: id }),
    priorities: z.strictObject({ low: id, normal: id, high: id, urgent: id }),
    activeChoiceId: id, inactiveChoiceId: id,
  }).optional(),
  /** Repair shop starter. Absent outside that install. Notes are a separate table with no client grant. */
  service: z.strictObject({
    repairsTableId: id, clientsTableId: id, mastersTableId: id, repliesTableId: id, notesTableId: id,
    dashboardScreenId: id, repairsScreenId: id, repairScreenId: id, clientsScreenId: id, clientScreenId: id,
    mastersScreenId: id, clientListScreenId: id, clientRepairScreenId: id,
    createFormId: id, replyFormId: id, noteFormId: id, assignFormId: id,
    repair: z.strictObject({
      number: id, device: id, serial: id, problem: id, diagnosis: id, work: id, parts: id, cost: id,
      client: id, clientName: id, clientEmail: id, master: id, masterEmail: id, status: id,
      deadline: id, createdAt: id, updatedAt: id, acceptedAt: id.optional(),
      lines: id.optional(), approval: id.optional(), partsEta: id.optional(),
    }),
    client: z.strictObject({ name: id, email: id, phone: id, note: id }),
    master: z.strictObject({ name: id, email: id, phone: id, photo: id.optional(), active: id }),
    reply: z.strictObject({ text: id, repair: id, at: id, author: id, authorEmail: id, clientEmail: id }),
    note: z.strictObject({ text: id, repair: id, at: id, author: id, authorEmail: id }),
    statuses: z.strictObject({
      fresh: id, progress: id, waitingParts: id, ready: id, done: id, cancelled: id,
    }),
    activeChoiceId: id, inactiveChoiceId: id,
  }).optional(),
  /** Equipment rental starter. Absent outside that install. Chat uses CorrespondenceModule. */
  prokat: z.strictObject({
    bookingsTableId: id, clientsTableId: id, staffTableId: id, itemsTableId: id,
    dashboardScreenId: id, bookingsScreenId: id, bookingScreenId: id,
    itemsScreenId: id, itemScreenId: id, timelineScreenId: id,
    clientsScreenId: id, clientScreenId: id, catalogScreenId: id,
    clientListScreenId: id, clientBookingScreenId: id,
    /** Owner «Настройки проката». Optional until ensureProkatHoldKit adds it. */
    settingsScreenId: id.optional(),
    createFormId: id, issueFormId: id, returnFormId: id, clientRequestFormId: id,
    booking: z.strictObject({
      number: id, title: id, client: id, clientName: id, clientEmail: id, items: id,
      from: id, to: id, price: id, deposit: id, lateFee: id, status: id,
      staff: id, staffEmail: id,
      issueCondition: id, issueDamages: id, issuePhotos: id, issueAt: id,
      returnCondition: id, returnDamages: id, returnPhotos: id, returnAt: id,
      depositReturned: id, depositWithheld: id, depositReason: id,
      createdAt: id, updatedAt: id,
      /** Hold deadline after start; staff may extend. Absent on older installs until ensured. */
      holdUntil: id.optional(),
      /** Why status moved to «Не забрали» / cancel — shown in history via row_changes. */
      statusReason: id.optional(),
    }),
    client: z.strictObject({ name: id, email: id, phone: id, note: id }),
    staff: z.strictObject({ name: id, email: id, phone: id, photo: id.optional(), active: id }),
    item: z.strictObject({
      name: id, photo: id.optional(), category: id, serial: id, tariff: id,
      rate: id, deposit: id, condition: id, status: id, busyUntil: id.optional(),
      showInCatalog: id.optional(),
      lateFeeMode: id.optional(), lateFeeValue: id.optional(),
      lateFeeGraceHours: id.optional(), lateFeeCapPerDay: id.optional(),
      /**
       * Optional per-item hold override (minutes). Empty = inherit business setting.
       * Sentinel -1 = never auto-cancel for this item.
       */
      holdAfterStartMinutes: id.optional(),
    }),
    statuses: z.strictObject({
      request: id, confirmed: id, issued: id, returned: id, overdue: id, cancelled: id,
      /** Pickup no-show. Optional so older published kits validate until ensured. */
      notPickedUp: id.optional(),
    }),
    itemStatuses: z.strictObject({
      free: id, rented: id, service: id, writtenOff: id,
    }),
    /**
     * Minutes to hold a booking after `from` before auto «Не забрали».
     * `null` = never cancel. Default when omitted: 120.
     */
    holdAfterStartMinutes: z.union([
      z.literal(30), z.literal(60), z.literal(120), z.literal(240), z.literal(720), z.literal(1440), z.null(),
    ]).optional(),
    activeChoiceId: id, inactiveChoiceId: id,
  }).optional(),
  /** Internal warehouse starter (stock from movements). Absent outside that install. */
  inventory: z.strictObject({
    itemsTableId: id, movementsTableId: id, warehousesTableId: id,
    itemsScreenId: id, itemScreenId: id, movementsScreenId: id,
    createItemScreenId: id.optional(),
    receiptFormId: id, issueFormId: id, writeOffFormId: id, transferFormId: id, itemEditFormId: id,
    createItemFormId: id.optional(),
    itemNameFieldId: id, itemSkuFieldId: id, itemBarcodeFieldId: id.optional(), itemCategoryFieldId: id,
    itemUnitFieldId: id, itemMinFieldId: id, itemCostFieldId: id, itemWarehouseFieldId: id,
    itemPhotoFieldId: id.optional(),
    itemStockFieldId: id, itemLowFieldId: id, itemMovementsFieldId: id, itemOpeningFieldId: id,
    movementNameFieldId: id, movementTypeFieldId: id, movementItemFieldId: id, movementQtyFieldId: id,
    movementWarehouseFieldId: id, movementWarehouseToFieldId: id, movementDateFieldId: id,
    movementNoteFieldId: id, movementAuthorFieldId: id,
    movementBeforeFieldId: id.optional(), movementAfterFieldId: id.optional(),
    warehouseNameFieldId: id,
    typeReceipt: id, typeIssue: id, typeWriteOff: id, typeTransfer: id,
    typeInventory: id.optional(),
    /** Stage 2 purchases. Absent on warehouses installed before supplier orders. */
    suppliersTableId: id.optional(),
    purchaseOrdersTableId: id.optional(),
    purchaseLinesTableId: id.optional(),
    purchasesScreenId: id.optional(),
    purchaseScreenId: id.optional(),
    createPurchaseScreenId: id.optional(),
    suppliersScreenId: id.optional(),
    supplierScreenId: id.optional(),
    createSupplierScreenId: id.optional(),
    createPurchaseFormId: id.optional(),
    editPurchaseFormId: id.optional(),
    createSupplierFormId: id.optional(),
    editSupplierFormId: id.optional(),
    supplierNameFieldId: id.optional(),
    supplierContactFieldId: id.optional(),
    supplierPhoneFieldId: id.optional(),
    supplierCommentFieldId: id.optional(),
    purchaseNameFieldId: id.optional(),
    purchaseNumberFieldId: id.optional(),
    purchaseSupplierFieldId: id.optional(),
    purchaseWarehouseFieldId: id.optional(),
    purchaseDateFieldId: id.optional(),
    purchaseStatusFieldId: id.optional(),
    purchaseTotalFieldId: id.optional(),
    purchaseCommentFieldId: id.optional(),
    purchaseLinesFieldId: id.optional(),
    purchaseCountFieldId: id.optional(),
    purchasePayloadFieldId: id.optional(),
    purchaseCreatedAtFieldId: id.optional(),
    purchaseCreatedByFieldId: id.optional(),
    purchaseOrderedAtFieldId: id.optional(),
    purchaseOrderedByFieldId: id.optional(),
    purchaseReceivedAtFieldId: id.optional(),
    purchaseReceivedByFieldId: id.optional(),
    purchaseCancelledAtFieldId: id.optional(),
    purchaseCancelledByFieldId: id.optional(),
    lineNameFieldId: id.optional(),
    lineOrderFieldId: id.optional(),
    lineProductFieldId: id.optional(),
    lineQtyFieldId: id.optional(),
    linePriceFieldId: id.optional(),
    lineTotalFieldId: id.optional(),
    statusDraft: id.optional(),
    statusOrdered: id.optional(),
    statusReceived: id.optional(),
    statusCancelled: id.optional(),
    /** Stage 3a inventory counts and reorder suggestions. */
    inventoryCountsTableId: id.optional(),
    inventoryCountLinesTableId: id.optional(),
    countsScreenId: id.optional(),
    countScreenId: id.optional(),
    createCountScreenId: id.optional(),
    reorderScreenId: id.optional(),
    createCountFormId: id.optional(),
    editCountFormId: id.optional(),
    reorderFormId: id.optional(),
    countNameFieldId: id.optional(),
    countNumberFieldId: id.optional(),
    countWarehouseFieldId: id.optional(),
    countDateFieldId: id.optional(),
    countStatusFieldId: id.optional(),
    countAuthorFieldId: id.optional(),
    countLinesFieldId: id.optional(),
    countProductCountFieldId: id.optional(),
    countDiscrepancyCountFieldId: id.optional(),
    countShortageFieldId: id.optional(),
    countSurplusFieldId: id.optional(),
    countPayloadFieldId: id.optional(),
    countCreatedAtFieldId: id.optional(),
    countCreatedByFieldId: id.optional(),
    countPostedAtFieldId: id.optional(),
    countPostedByFieldId: id.optional(),
    countCancelledAtFieldId: id.optional(),
    countCancelledByFieldId: id.optional(),
    countLineNameFieldId: id.optional(),
    countLineCountFieldId: id.optional(),
    countLineProductFieldId: id.optional(),
    countLineSystemFieldId: id.optional(),
    countLineActualFieldId: id.optional(),
    countLineDiffFieldId: id.optional(),
    countLineAmountFieldId: id.optional(),
    countStatusDraft: id.optional(),
    countStatusPosted: id.optional(),
    countStatusCancelled: id.optional(),
    reorderPayloadFieldId: id.optional(),
  }).optional(),
  /** Flower shop starter: stock from batches + multi-line receipt. Absent outside that install. */
  flower: z.strictObject({
    itemsTableId: id,
    batchesTableId: id,
    movementsTableId: id,
    receiptsTableId: id,
    skladScreenId: id,
    priemkaScreenId: id,
    itemScreenId: id,
    receiptFormId: id,
    itemNameFieldId: id,
    itemTypeFieldId: id,
    itemStockFieldId: id,
    itemCostFieldId: id,
    itemAgeFieldId: id,
    itemFreshnessFieldId: id,
    itemOldestFieldId: id,
    /** Optional barcode / SKU for counter search and scanners. */
    itemBarcodeFieldId: id.optional(),
    /** Optional product photo on the item row. */
    itemPhotoFieldId: id.optional(),
    typeFlower: id,
    typeGreen: id,
    typePack: id,
    freshnessFresh: id,
    freshnessSoon: id,
    freshnessSpoil: id,
    receiptDateFieldId: id,
    receiptSupplierFieldId: id,
    receiptNoteFieldId: id,
    receiptPayloadFieldId: id,
    receiptTotalFieldId: id,
    batchItemFieldId: id,
    batchQtyFieldId: id,
    batchRemainingFieldId: id,
    batchPriceFieldId: id,
    batchReceivedAtFieldId: id,
    batchSupplierFieldId: id,
    batchNoteFieldId: id,
    batchNameFieldId: id,
    movementNameFieldId: id,
    movementKindFieldId: id,
    movementItemFieldId: id,
    movementBatchFieldId: id,
    movementQtyFieldId: id,
    movementDateFieldId: id,
    movementNoteFieldId: id,
    movementReasonFieldId: id,
    movementCostFieldId: id,
    movementAuthorFieldId: id,
    typeReceipt: id,
    typeWriteOff: id,
    writeOffsScreenId: id,
    writeOffFormId: id,
    reasonWilted: id,
    reasonDefect: id,
    reasonDisplay: id,
    reasonOther: id,
    /** Inclusive max age (days) still counted as fresh / soon for flowers. */
    flowerFreshMaxDays: z.number().int().min(0).max(365),
    flowerSoonMaxDays: z.number().int().min(0).max(365),
    /** Inclusive max age for greens. */
    greenFreshMaxDays: z.number().int().min(0).max(365),
    greenSoonMaxDays: z.number().int().min(0).max(365),
    /** Bouquets / tech cards (PR3). Optional so older published flower apps stay valid. */
    bouquetsTableId: id.optional(),
    bouquetsScreenId: id.optional(),
    bouquetFormId: id.optional(),
    bouquetNameFieldId: id.optional(),
    bouquetCompositionFieldId: id.optional(),
    bouquetCompositionTextFieldId: id.optional(),
    bouquetCostFieldId: id.optional(),
    bouquetMarkupFieldId: id.optional(),
    bouquetPriceFieldId: id.optional(),
    bouquetManualPriceFieldId: id.optional(),
    bouquetMarginFieldId: id.optional(),
    bouquetAvailableFieldId: id.optional(),
    bouquetShortfallFieldId: id.optional(),
    /** Default markup % for new bouquets (e.g. 100 → price = 2× cost). */
    defaultMarkupPercent: z.number().min(0).max(1000).optional(),
    /** Counter sales / Касса (PR4). Optional so older published flower apps stay valid. */
    typeSale: id.optional(),
    salesTableId: id.optional(),
    salesScreenId: id.optional(),
    kassaScreenId: id.optional(),
    saleFormId: id.optional(),
    saleNameFieldId: id.optional(),
    saleCompositionFieldId: id.optional(),
    saleCompositionTextFieldId: id.optional(),
    saleCostFieldId: id.optional(),
    saleMarkupFieldId: id.optional(),
    salePriceFieldId: id.optional(),
    saleManualPriceFieldId: id.optional(),
    saleMarginFieldId: id.optional(),
    salePaymentFieldId: id.optional(),
    saleDateFieldId: id.optional(),
    saleSellerFieldId: id.optional(),
    paymentCash: id.optional(),
    paymentCard: id.optional(),
    paymentTransfer: id.optional(),
    /** Client storefront + checkout (PR5). Optional so older flower apps stay valid. */
    ordersTableId: id.optional(),
    storefrontScreenId: id.optional(),
    checkoutScreenId: id.optional(),
    orderSuccessScreenId: id.optional(),
    ordersScreenId: id.optional(),
    /** Owner home: Сегодня (assemble queue, slots, soon-to-sell). */
    todayScreenId: id.optional(),
    checkoutFormId: id.optional(),
    orderNumberFieldId: id.optional(),
    orderCreatedAtFieldId: id.optional(),
    orderFulfillmentFieldId: id.optional(),
    orderDateFieldId: id.optional(),
    orderSlotFieldId: id.optional(),
    orderClientNameFieldId: id.optional(),
    orderClientPhoneFieldId: id.optional(),
    orderRecipientOtherFieldId: id.optional(),
    orderRecipientNameFieldId: id.optional(),
    orderRecipientPhoneFieldId: id.optional(),
    orderAddressFieldId: id.optional(),
    orderCardTextFieldId: id.optional(),
    orderPaymentFieldId: id.optional(),
    orderStatusFieldId: id.optional(),
    orderCartFieldId: id.optional(),
    orderCompositionFieldId: id.optional(),
    orderTotalFieldId: id.optional(),
    orderSubmissionFieldId: id.optional(),
    /** JSON FIFO take log written when moving to «Собирается» (idempotency + return). */
    orderStockTakeFieldId: id.optional(),
    /** Append-only status history lines for the order detail drawer. */
    orderStatusHistoryFieldId: id.optional(),
    orderStatusNew: id.optional(),
    orderStatusCollecting: id.optional(),
    orderStatusReady: id.optional(),
    /** @deprecated Prefer orderStatusDone; kept for older published apps. */
    orderStatusDelivered: id.optional(),
    orderStatusInDelivery: id.optional(),
    orderStatusDone: id.optional(),
    orderStatusCancelled: id.optional(),
    orderFulfillmentDelivery: id.optional(),
    orderFulfillmentPickup: id.optional(),
    orderPaymentOnReceive: id.optional(),
    orderPaymentTransfer: id.optional(),
    /**
     * When bouquet «Доступно» is 0: show «Под заказ» (still orderable) or hide.
     * Default preorder.
     */
    zeroAvailableMode: z.enum(['preorder', 'hide']).optional(),
    shopName: z.string().min(1).max(120).optional(),
    shopTagline: z.string().min(1).max(200).optional(),
    /** Storefront retail fields on Номенклатура (single stems + goods). */
    itemRetailPriceFieldId: id.optional(),
    itemStorefrontVisibleFieldId: id.optional(),
    itemDescriptionFieldId: id.optional(),
    itemArtKeyFieldId: id.optional(),
    itemCatalogCategoryFieldId: id.optional(),
    /** Owner-managed storefront categories (Букеты/Цветы/Свечи/…). */
    catalogCategories: z.array(z.strictObject({
      id: z.string().min(1).max(40),
      name: z.string().min(1).max(80),
      kind: z.enum(['bouquets', 'flowers', 'goods']),
      sort: z.number().int().min(0).max(10_000),
      hidden: z.boolean(),
    })).max(40).optional(),
    catalogScreenId: id.optional(),
    /** Owner «Товары»: product edit screen + create/edit forms over Номенклатура. */
    catalogProductScreenId: id.optional(),
    catalogCreateFormId: id.optional(),
    catalogEditFormId: id.optional(),
    /** Owner «Доставка» screen: edit delivery slots inside the running app. */
    deliveryScreenId: id.optional(),
    /** Owner «Отчёты»: period KPIs, charts, breakdowns (PR8). */
    reportsScreenId: id.optional(),
    /** CRM clients (PR7): list + card, memorable dates, reminders. */
    clientsTableId: id.optional(),
    clientsScreenId: id.optional(),
    clientScreenId: id.optional(),
    /** Client account: order history (storefront cabinet). */
    accountOrdersScreenId: id.optional(),
    /** Client account: memorable dates + saved recipients. */
    accountDatesScreenId: id.optional(),
    /** Client account: name / phone / email profile. */
    accountProfileScreenId: id.optional(),
    clientNameFieldId: id.optional(),
    clientPhoneFieldId: id.optional(),
    clientNoteFieldId: id.optional(),
    clientDatesFieldId: id.optional(),
    clientRecipientsFieldId: id.optional(),
    clientRemindersFieldId: id.optional(),
    /** Optional walk-in client on hall sales. */
    saleClientNameFieldId: id.optional(),
    saleClientPhoneFieldId: id.optional(),
    /** Bouquet photo confirmation for client (PR7b). */
    orderPhotoFieldId: id.optional(),
    orderPhotoTokenFieldId: id.optional(),
    orderPhotoStatusFieldId: id.optional(),
    orderPhotoCommentFieldId: id.optional(),
    orderPhotoFormId: id.optional(),
    orderPhotoStatusSent: id.optional(),
    orderPhotoStatusConfirmed: id.optional(),
    orderPhotoStatusChange: id.optional(),
    /** Occasion tags + bouquet-of-the-day on Букеты. */
    bouquetOccasionsFieldId: id.optional(),
    bouquetDayDateFieldId: id.optional(),
    bouquetDayDiscountFieldId: id.optional(),
    bouquetBasePriceFieldId: id.optional(),
    /** Delivery slots configured by the business (checkout). */
    delivery: z.strictObject({
      minLeadMinutes: z.number().int().min(0).max(10_080),
      pickupStart: z.string().min(4).max(5),
      pickupEnd: z.string().min(4).max(5),
      slots: z.array(z.strictObject({
        id: z.string().min(1).max(40),
        label: z.string().min(1).max(80),
        start: z.string().min(4).max(5),
        end: z.string().min(4).max(5),
        price: z.number().min(0).max(1_000_000),
        maxOrders: z.number().int().min(0).max(10_000).nullable(),
        days: z.array(z.number().int().min(0).max(6)).max(7),
        enabled: z.boolean(),
        express: z.boolean().optional(),
      })).max(20),
    }).optional(),
    orderDeliveryFeeFieldId: id.optional(),
  }).optional(),
})
export type AppV2 = z.infer<typeof appV2Schema>
export type AppV2Workflow = AppV2['workflows'][number]
export type AppV2Grant = AppV2['policy']['tables'][number]['grants'][number]
export function appV2ChildIds(node: AppV2Node): readonly string[] { return 'childIds' in node ? node.childIds : node.type === 'collection' ? node.itemIds : [] }
