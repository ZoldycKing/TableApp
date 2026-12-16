import {
  bigint,
  bigserial,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  pgSequence,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'


// --- Пользователи и воркспейсы ----------------------------------------------

export const users = pgTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  name: text('name'),
  avatarKey: text('avatar_key'),
  /*
   * Второй фактор владельца. Секрет нужен для проверки кодов, поэтому лежит
   * как есть; резервные коды — только хэшами, они равносильны паролю.
   */
  totpSecret: text('totp_secret'),
  totpEnabledAt: timestamp('totp_enabled_at', { withTimezone: true }),
  recoveryCodes: jsonb('recovery_codes').$type<string[]>(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('users_email_key').on(t.email)])

export const workspaces = pgTable('workspaces', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  ownerId: text('owner_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  businessProfile: jsonb('business_profile').$type<import('@tableapp/schema').BusinessProfile>(),
  plan: text('plan').notNull().default('free'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('workspaces_slug_key').on(t.slug)])

/** Роли уровня воркспейса: owner, editor, viewer. */
export const workspaceMembers = pgTable('workspace_members', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: text('role').notNull().default('editor'),
  /** null inherits the workspace role; an explicit map is a table allowlist. */
  tableAccess: jsonb('table_access').$type<Record<string,'none'|'view'|'edit'> | null>(),
  invitedEmail: text('invited_email'),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.workspaceId, t.userId] }),
  index('workspace_members_user_idx').on(t.userId),
])

/** Одноразовые ссылки для входа. Хранится только хэш токена. */
export const authTokens = pgTable('auth_tokens', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  tokenHash: text('token_hash').notNull(),
  purpose: text('purpose').notNull().default('workspace_login'),
  appId: text('app_id'),
  /*
   * Код из письма хранится хэшем вместе со ссылкой: ссылка удобна на телефоне,
   * код — когда письмо открыли не на том устройстве, где начат вход.
   * challengeId связывает попытку с браузером, из которого её запросили,
   * поэтому пересланное письмо сам по себе вход не даёт.
   */
  codeHash: text('code_hash'),
  /** Код уже сверен, но вход не завершён: ждём второй фактор. */
  codeVerifiedAt: timestamp('code_verified_at', { withTimezone: true }),
  /** Что человек выбрал на входе: своё пространство или рабочее приложение. */
  intent: text('intent').notNull().default('owner'),
  challengeId: text('challenge_id'),
  attempts: integer('attempts').notNull().default(0),
  /**
   * Письмо с этим кодом действительно ушло провайдеру.
   *
   * Нужно, чтобы разделить два ограничения: сколько кодов человек получил
   * (считаются только доставленные) и сколько раз он просил письмо (это
   * считает отдельный счётчик частоты). Иначе лежащий почтовый сервис
   * съедал бы лимит кодов, и человек оставался бы без входа из-за нашей
   * неисправности.
   */
  delivered: boolean('delivered').notNull().default(false),
  requestIp: text('request_ip'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  consumedAt: timestamp('consumed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('auth_tokens_hash_key').on(t.tokenHash),
  index('auth_tokens_email_idx').on(t.email),
  index('auth_tokens_challenge_idx').on(t.challengeId),
  index('auth_tokens_created_idx').on(t.createdAt),
])

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  /* Чем и откуда вошли — чтобы человек узнал своё устройство в списке. */
  userAgent: text('user_agent'),
  ip: text('ip'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('sessions_user_idx').on(t.userId)])

/**
 * Журнал входов. Пишем и удачные, и неудачные попытки: подозрительное видно
 * только в сравнении, а человеку важно заметить чужой вход со стороны.
 */
export const authEvents = pgTable('auth_events', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  kind: text('kind').notNull(),
  circuit: text('circuit').notNull().default('member'),
  ip: text('ip'),
  userAgent: text('user_agent'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('auth_events_email_idx').on(t.email, t.createdAt)])

// --- База: таблицы, поля, строки, представления ------------------------------

export const tables = pgTable('tables', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  icon: text('icon').notNull().default('table'),
  position: text('position').notNull(),
  /** Поле-заголовок строки. Показывается первым в гриде и в карточках приложения. */
  primaryFieldId: text('primary_field_id'),
  /**
   * Шаблон, из которого выросла таблица. Нужен, чтобы предупредить: строки
   * здесь — примеры, а не данные фирмы, и чтобы уметь убрать их одним нажатием.
   */
  templateId: text('template_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('tables_workspace_idx').on(t.workspaceId, t.position), uniqueIndex('tables_owned_key').on(t.workspaceId, t.id)])

/**
 * Поля — это метаданные. Добавление поля не выполняет DDL и не блокирует таблицу:
 * данные лежат в rows.data под ключом = id поля.
 */
export const fields = pgTable('fields', {
  id: text('id').primaryKey(),
  tableId: text('table_id').notNull().references(() => tables.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull(),
  options: jsonb('options').notNull().default({}),
  description: text('description'),
  position: text('position').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('fields_table_idx').on(t.tableId, t.position),
  uniqueIndex('fields_table_name_key').on(t.tableId, t.name),
])

export const rowSyncRevision = pgSequence('row_sync_revision_seq')
export const rows = pgTable('rows', {
  id: text('id').primaryKey(),
  tableId: text('table_id').notNull().references(() => tables.id, { onDelete: 'cascade' }),
  /** Ключи — id полей, не имена: переименование поля не трогает данные. */
  data: jsonb('data').notNull().default({}),
  position: text('position').notNull(),
  /** Оптимистическая блокировка: клиент присылает версию, сервер её проверяет. */
  version: integer('version').notNull().default(0),
  /** Assigned while holding the workspace usage lock; ordered by commit. */
  syncRevision: bigint('sync_revision', { mode: 'number' }).notNull().default(sql`nextval('row_sync_revision_seq')`),
  /**
   * Строка-пример из шаблона. Отмечаем явно: «удалить примеры» обязано
   * удалять ровно то, что положил шаблон, и ничего из внесённого человеком.
   */
  sample: boolean('sample').notNull().default(false),
  createdBy: text('created_by'),
  updatedBy: text('updated_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  /** Мягкое удаление: строку можно вернуть из корзины в течение срока хранения. */
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
}, (t) => [
  index('rows_table_position_idx').on(t.tableId, t.position),
  index('rows_table_updated_idx').on(t.tableId, t.updatedAt),
  index('rows_table_sync_idx').on(t.tableId, t.syncRevision),
  uniqueIndex('rows_owned_key').on(t.tableId, t.id),
])

export const views = pgTable('views', {
  id: text('id').primaryKey(),
  tableId: text('table_id').notNull().references(() => tables.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  type: text('type').notNull(),
  config: jsonb('config').notNull().default({}),
  /** Built-in tabs: all / mine / unpaid — cannot be deleted. */
  systemKey: text('system_key'),
  position: text('position').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('views_table_idx').on(t.tableId, t.position),
  uniqueIndex('views_table_system_key').on(t.tableId, t.systemKey),
])

/**
 * Журнал изменений. Пишется с первого дня, хотя UI истории версий появится позже:
 * отмена действий, история и будущие автоматизации вырастают отсюда,
 * а задним числом этот лог не восстановить.
 */
export const rowChanges = pgTable('row_changes', {
  id: text('id').primaryKey(),
  tableId: text('table_id').notNull().references(() => tables.id, { onDelete: 'cascade' }),
  rowId: text('row_id').notNull(),
  op: text('op').notNull(),
  /**
   * Адрес анонимного отправителя. Пишется только для заявок от гостя: по нему
   * считается частота обращений, иначе публичная форма — открытая труба.
   * У вошедших есть имя, и адрес для них не собираем.
   */
  actorIp: text('actor_ip'),
  before: jsonb('before'),
  after: jsonb('after'),
  actorId: text('actor_id'),
  actorKind: text('actor_kind').notNull().default('member'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('row_changes_row_idx').on(t.rowId, t.createdAt),
  index('row_changes_table_idx').on(t.tableId, t.createdAt),
])

// --- Приложения --------------------------------------------------------------

/** Accepted stock contracts survive changes/deletion of the originating app. */
export const orderStockReservations = pgTable('order_stock_reservations', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  orderTableId: text('order_table_id').notNull(),
  orderRowId: text('order_row_id').notNull(),
  state: text('state').$type<'reserved' | 'released' | 'issued' | 'returned'>().notNull().default('reserved'),
  contract: jsonb('contract').$type<{ order: import('@tableapp/schema').CustomerWorkflow; inventory: import('@tableapp/schema').InventoryConfig }>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.orderTableId, t.orderRowId] }),
  foreignKey({ columns: [t.workspaceId, t.orderTableId], foreignColumns: [tables.workspaceId, tables.id] }).onDelete('cascade'),
  foreignKey({ columns: [t.orderTableId, t.orderRowId], foreignColumns: [rows.tableId, rows.id] }).onDelete('cascade'),
  check('order_stock_state_check', sql`${t.state} in ('reserved','released','issued','returned')`),
])

export const orderStockItems = pgTable('order_stock_items', {
  workspaceId: text('workspace_id').notNull(),
  orderTableId: text('order_table_id').notNull(),
  orderRowId: text('order_row_id').notNull(),
  productTableId: text('product_table_id').notNull(),
  productRowId: text('product_row_id').notNull(),
  quantity: integer('quantity').notNull(),
  positionIds: jsonb('position_ids').$type<string[]>().notNull(),
  issueMovementId: text('issue_movement_id'),
  returnMovementId: text('return_movement_id'),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.orderTableId, t.orderRowId, t.productRowId] }),
  index('order_stock_product_idx').on(t.workspaceId, t.productTableId, t.productRowId),
  foreignKey({ columns: [t.workspaceId, t.orderTableId, t.orderRowId], foreignColumns: [orderStockReservations.workspaceId, orderStockReservations.orderTableId, orderStockReservations.orderRowId] }).onDelete('cascade'),
  foreignKey({ columns: [t.workspaceId, t.productTableId], foreignColumns: [tables.workspaceId, tables.id] }).onDelete('cascade'),
  foreignKey({ columns: [t.productTableId, t.productRowId], foreignColumns: [rows.tableId, rows.id] }).onDelete('cascade'),
  check('order_stock_quantity_check', sql`${t.quantity}>0`),
])

/** A completed production run and its stock receipt retain their bindings after app deletion. */
export const productionStockRuns = pgTable('production_stock_runs', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  productionTableId: text('production_table_id').notNull(),
  runRowId: text('run_row_id').notNull(),
  productTableId: text('product_table_id').notNull(),
  productRowId: text('product_row_id').notNull(),
  stockMovementTableId: text('stock_movement_table_id').notNull(),
  stockMovementRowId: text('stock_movement_row_id').notNull(),
  actorId: text('actor_id').notNull(),
  payloadHash: text('payload_hash').notNull(),
  outputQuantity: integer('output_quantity').notNull(),
  contract: jsonb('contract').$type<{
    production: import('@tableapp/schema').ProductionConfig
    inventory: import('@tableapp/schema').InventoryConfig
    materialMovements: { tableId: string; rowId: string; materialId: string; quantity: number }[]
  }>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.productionTableId, t.runRowId] }),
  uniqueIndex('production_stock_receipt_key').on(t.workspaceId, t.stockMovementTableId, t.stockMovementRowId),
  index('production_stock_product_idx').on(t.workspaceId, t.productTableId, t.productRowId),
  foreignKey({ name: 'production_stock_run_table_fk', columns: [t.workspaceId, t.productionTableId], foreignColumns: [tables.workspaceId, tables.id] }),
  foreignKey({ name: 'production_stock_product_table_fk', columns: [t.workspaceId, t.productTableId], foreignColumns: [tables.workspaceId, tables.id] }),
  foreignKey({ name: 'production_stock_receipt_table_fk', columns: [t.workspaceId, t.stockMovementTableId], foreignColumns: [tables.workspaceId, tables.id] }),
  foreignKey({ name: 'production_stock_run_row_fk', columns: [t.productionTableId, t.runRowId], foreignColumns: [rows.tableId, rows.id] }),
  foreignKey({ name: 'production_stock_product_row_fk', columns: [t.productTableId, t.productRowId], foreignColumns: [rows.tableId, rows.id] }),
  foreignKey({ name: 'production_stock_receipt_row_fk', columns: [t.stockMovementTableId, t.stockMovementRowId], foreignColumns: [rows.tableId, rows.id] }),
  check('production_stock_quantity_check', sql`${t.outputQuantity}>0`),
  check('production_stock_payload_hash_check', sql`${t.payloadHash} ~ '^[a-f0-9]{64}$'`),
])

/** One handoff per order. Contract preserves the accepted workflow after an app is removed. */
export const orderDeliveries = pgTable('order_deliveries', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  orderTableId: text('order_table_id').notNull(),
  orderRowId: text('order_row_id').notNull(),
  deliveryTableId: text('delivery_table_id').notNull(),
  deliveryRowId: text('delivery_row_id').notNull(),
  contract: jsonb('contract').$type<{ order: import('@tableapp/schema').CustomerWorkflow; delivery: import('@tableapp/schema').CustomerWorkflow }>().notNull(),
  orderStatusBefore: text('order_status_before').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.workspaceId, t.orderTableId, t.orderRowId] }),
  uniqueIndex('order_deliveries_delivery_key').on(t.workspaceId, t.deliveryTableId, t.deliveryRowId),
  foreignKey({ name: 'order_deliveries_order_table_fk', columns: [t.workspaceId, t.orderTableId], foreignColumns: [tables.workspaceId, tables.id] }).onDelete('cascade'),
  foreignKey({ name: 'order_deliveries_delivery_table_fk', columns: [t.workspaceId, t.deliveryTableId], foreignColumns: [tables.workspaceId, tables.id] }).onDelete('cascade'),
  foreignKey({ name: 'order_deliveries_order_row_fk', columns: [t.orderTableId, t.orderRowId], foreignColumns: [rows.tableId, rows.id] }).onDelete('cascade'),
  foreignKey({ name: 'order_deliveries_delivery_row_fk', columns: [t.deliveryTableId, t.deliveryRowId], foreignColumns: [rows.tableId, rows.id] }).onDelete('cascade'),
])

/**
 * Применённые правки из очереди устройств.
 *
 * Нужна для двух вещей. Первое — идемпотентность: связь может оборваться
 * после записи, но до ответа, и повтор не должен создавать дубль. Второе —
 * объяснимость: когда правка не применилась, человек должен увидеть почему,
 * в том числе с другого устройства.
 */
export const mutations = pgTable('mutations', {
  id: text('id').primaryKey(),
  deviceId: text('device_id').notNull(),
  actorId: text('actor_id'),
  actorKind: text('actor_kind').notNull().default('member'),
  tableId: text('table_id').notNull().references(() => tables.id, { onDelete: 'cascade' }),
  rowId: text('row_id').notNull(),
  fieldId: text('field_id'),
  op: text('op').notNull(),
  /** Значение, которое человек видел, и то, которое он поставил. */
  base: jsonb('base'),
  next: jsonb('next'),
  status: text('status').notNull(),
  reason: text('reason'),
  /** Часы устройства — только для подписи, в решениях не участвуют. */
  clientAt: timestamp('client_at', { withTimezone: true }),
  appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('mutations_row_idx').on(t.rowId, t.appliedAt),
  index('mutations_device_idx').on(t.deviceId, t.appliedAt),
])

export const apps = pgTable('apps', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  theme: jsonb('theme').notNull().default({}),
  accessMode: text('access_mode').notNull().default('allowlist'),
  allowlist: jsonb('allowlist').notNull().default([]),
  rowAccessRules: jsonb('row_access_rules').notNull().default([]),
  homeScreenId: text('home_screen_id'),
  /** Черновик редактируется, опубликованный снимок отдаётся рантайму. */
  draft: jsonb('draft').notNull().default({}),
  published: jsonb('published'),
  publishedAt: timestamp('published_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('apps_slug_key').on(t.slug),
  uniqueIndex('apps_workspace_id_key').on(t.workspaceId, t.id),
  index('apps_workspace_idx').on(t.workspaceId),
])

/** One explicitly selected client app per business; the composite FK prevents cross-workspace binding. */
export const workspaceClientApps = pgTable('workspace_client_apps', {
  workspaceId: text('workspace_id').primaryKey().references(() => workspaces.id, { onDelete: 'cascade' }),
  appId: text('app_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [foreignKey({ name: 'workspace_client_apps_owned_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade')])

export const stockAutomations = pgTable('stock_automations', {
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').primaryKey(),
  itemTableId: text('item_table_id').notNull(),
  minimumFieldId: text('minimum_field_id').notNull(),
  taskTableId: text('task_table_id').notNull(),
  taskFields: jsonb('task_fields').$type<{ title: string; item: string; stock: string; minimum: string; done: string }>().notNull(),
  localTime: text('local_time').notNull(),
  timeZone: text('time_zone').notNull(),
  nextRunAt: timestamp('next_run_at', { withTimezone: true }),
}, t => [
  uniqueIndex('stock_automations_owned_key').on(t.workspaceId, t.appId),
  uniqueIndex('stock_automations_items_key').on(t.workspaceId, t.itemTableId),
  index('stock_automations_due_idx').on(t.nextRunAt).where(sql`${t.nextRunAt} is not null`),
  foreignKey({ name: 'stock_automations_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
])

export const stockAutomationRuns = pgTable('stock_automation_runs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  scheduledFor: timestamp('scheduled_for', { withTimezone: true }).notNull(),
  trigger: text('trigger', { enum: ['schedule', 'manual'] }).notNull(),
  status: text('status', { enum: ['queued', 'succeeded', 'failed', 'cancelled'] }).notNull().default('queued'),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  checked: integer('checked').notNull().default(0),
  createdTasks: integer('created_tasks').notNull().default(0),
  error: text('error'),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, t => [
  index('stock_automation_runs_history_idx').on(t.appId, t.scheduledFor.desc()),
  index('stock_automation_runs_queue_idx').on(t.readyAt).where(sql`${t.status} = 'queued'`),
  uniqueIndex('stock_automation_runs_occurrence_key').on(t.appId, t.scheduledFor).where(sql`${t.trigger} = 'schedule'`),
  foreignKey({ name: 'stock_automation_runs_schedule_fk', columns: [t.workspaceId, t.appId], foreignColumns: [stockAutomations.workspaceId, stockAutomations.appId] }).onDelete('cascade'),
  check('stock_automation_runs_status_check', sql`${t.status} in ('queued', 'succeeded', 'failed', 'cancelled')`),
  check('stock_automation_runs_trigger_check', sql`${t.trigger} in ('schedule', 'manual')`),
])

/** Configuration checkpoints only. Business rows and attachments are never part of a restore. */
export const appConfigVersions = pgTable('app_config_versions', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  number: integer('number').notNull(),
  kind: text('kind').notNull(),
  definition: jsonb('definition').notNull(),
  fingerprint: text('fingerprint').notNull(),
  authorId: text('author_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('app_config_versions_number_key').on(t.appId, t.number),
  foreignKey({ name: 'app_config_versions_owned_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
])

/** A committed action receipt makes retries safe even after its row is edited or deleted. */
export const builderActionRuns = pgTable('builder_action_runs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  userId: text('user_id').notNull(),
  requestId: text('request_id').notNull(),
  definitionRevision: text('definition_revision').notNull(),
  workflowId: text('workflow_id').notNull(),
  eventNodeId: text('event_node_id').notNull(),
  payloadHash: text('payload_hash').notNull(),
  tableId: text('table_id'),
  rowId: text('row_id'),
  outcome: jsonb('outcome'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('builder_action_runs_retry_key').on(t.appId, t.userId, t.requestId),
  foreignKey({ name: 'builder_action_runs_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
  foreignKey({ name: 'builder_action_runs_member_fk', columns: [t.workspaceId, t.userId], foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId] }).onDelete('cascade'),
])

/** Execution attempts contain no posted form values. Failed writes are rolled back before logging. */
export const builderWorkflowRuns = pgTable('builder_workflow_runs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  userId: text('user_id').notNull(),
  requestId: text('request_id').notNull(),
  workflowId: text('workflow_id').notNull(),
  workflowName: text('workflow_name').notNull(),
  eventNodeId: text('event_node_id').notNull(),
  definitionRevision: text('definition_revision').notNull(),
  status: text('status', { enum: ['succeeded', 'failed'] }).notNull(),
  error: text('error'),
  trace: jsonb('trace').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  index('builder_workflow_runs_history_idx').on(t.appId, t.userId, t.createdAt, t.id),
  foreignKey({ name: 'builder_workflow_runs_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
  foreignKey({ name: 'builder_workflow_runs_member_fk', columns: [t.workspaceId, t.userId], foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId] }).onDelete('cascade'),
  check('builder_workflow_runs_status_check', sql`${t.status} in ('succeeded', 'failed')`),
])

/** Personal learning progress is separate from the shared and published app definition. */
export const builderLearning = pgTable('builder_learning', {
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  userId: text('user_id').notNull(),
  version: integer('version').notNull().default(1),
  targetNodeId: text('target_node_id').notNull(),
  baseline: text('baseline').notNull(),
  listDone: boolean('list_done').notNull().default(false),
  listSkipped: boolean('list_skipped').notNull().default(false),
  recordDone: boolean('record_done').notNull().default(false),
  recordSkipped: boolean('record_skipped').notNull().default(false),
  saveDone: boolean('save_done').notNull().default(false),
  saveSkipped: boolean('save_skipped').notNull().default(false),
  accessDone: boolean('access_done').notNull().default(false),
  accessSkipped: boolean('access_skipped').notNull().default(false),
  publishDone: boolean('publish_done').notNull().default(false),
  publishSkipped: boolean('publish_skipped').notNull().default(false),
  paused: boolean('paused').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.appId, t.userId] }),
  foreignKey({ name: 'builder_learning_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
  foreignKey({ name: 'builder_learning_member_fk', columns: [t.workspaceId, t.userId], foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId] }).onDelete('cascade'),
  check('builder_learning_steps_check', sql`NOT (${t.listDone} AND ${t.listSkipped}) AND NOT (${t.recordDone} AND ${t.recordSkipped})`),
  check('builder_learning_publication_steps_check', sql`NOT (${t.accessDone} AND ${t.accessSkipped}) AND NOT (${t.publishDone} AND ${t.publishSkipped})`),
  check('builder_learning_save_step_check', sql`NOT (${t.saveDone} AND ${t.saveSkipped})`),
])

/** Verified identity is shared; the profile and contact data belong to one business. */
export const businessCustomers = pgTable('business_customers', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  name: text('name'),
  phone: text('phone'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex('business_customers_email_key').on(t.workspaceId, t.email), uniqueIndex('business_customers_owned_key').on(t.workspaceId, t.id)])

/** Lazy links preserve app users/history without transferring app roles to a business profile. */
export const businessCustomerApps = pgTable('business_customer_apps', {
  workspaceId: text('workspace_id').notNull(),
  customerId: text('customer_id').notNull(),
  appId: text('app_id').notNull(),
}, (t) => [primaryKey({ columns: [t.customerId, t.appId] }),
  foreignKey({ name: 'business_customer_apps_owned_customer_fk', columns: [t.workspaceId, t.customerId], foreignColumns: [businessCustomers.workspaceId, businessCustomers.id] }).onDelete('cascade'),
  foreignKey({ name: 'business_customer_apps_owned_app_fk', columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('cascade'),
])

/** Конечные пользователи приложений. Отдельный контур: мест не занимают, платы нет. */
export const appUsers = pgTable('app_users', {
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  email: text('email').notNull(),
  name: text('name'),
  /**
   * Роль, полученная не из списка доступа.
   *
   * Заполняется у того, кто пришёл с витрины и подтвердил почту: владелец
   * его не вписывал, а доступ у него быть должен — иначе он не увидит
   * собственный заказ. Список доступа всегда важнее: если владелец внёс
   * этот адрес, действует его запись, а не эта.
   */
  roleId: text('role_id'),
  /** Откуда взялся: `invite` — владелец внёс, `intake` — пришёл с витрины. */
  joinedVia: text('joined_via').notNull().default('invite'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('app_users_app_email_key').on(t.appId, t.email),
  uniqueIndex('app_users_app_id_key').on(t.appId,t.id),
  index('app_users_email_idx').on(t.email),
])

/** Published app executions belong to app users, never workspace memberships. */
export const appActionRuns=pgTable('app_action_runs',{
  id:text('id').primaryKey(),workspaceId:text('workspace_id').notNull(),appId:text('app_id').notNull(),userId:text('user_id').notNull(),requestId:text('request_id').notNull(),definitionRevision:text('definition_revision').notNull(),workflowId:text('workflow_id').notNull(),eventNodeId:text('event_node_id').notNull(),payloadHash:text('payload_hash').notNull(),tableId:text('table_id'),rowId:text('row_id'),outcome:jsonb('outcome'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
  uniqueIndex('app_action_runs_retry_key').on(t.appId,t.userId,t.requestId),
  foreignKey({name:'app_action_runs_app_fk',columns:[t.workspaceId,t.appId],foreignColumns:[apps.workspaceId,apps.id]}).onDelete('cascade'),
  foreignKey({name:'app_action_runs_user_fk',columns:[t.appId,t.userId],foreignColumns:[appUsers.appId,appUsers.id]}).onDelete('cascade'),
])
export const appWorkflowRuns=pgTable('app_workflow_runs',{
  id:text('id').primaryKey(),workspaceId:text('workspace_id').notNull(),appId:text('app_id').notNull(),userId:text('user_id').notNull(),requestId:text('request_id').notNull(),workflowId:text('workflow_id').notNull(),workflowName:text('workflow_name').notNull(),eventNodeId:text('event_node_id').notNull(),definitionRevision:text('definition_revision').notNull(),status:text('status',{enum:['succeeded','failed']}).notNull(),error:text('error'),trace:jsonb('trace').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
  index('app_workflow_runs_history_idx').on(t.appId,t.userId,t.createdAt,t.id),
  foreignKey({name:'app_workflow_runs_app_fk',columns:[t.workspaceId,t.appId],foreignColumns:[apps.workspaceId,apps.id]}).onDelete('cascade'),
  foreignKey({name:'app_workflow_runs_user_fk',columns:[t.appId,t.userId],foreignColumns:[appUsers.appId,appUsers.id]}).onDelete('cascade'),
  check('app_workflow_runs_status_check',sql`${t.status} in ('succeeded', 'failed')`),
])

/**
 * Сессия сотрудника заводится на почту, а не на приложение.
 * Право на конкретное приложение перечитывается из списка доступа при каждом
 * запросе: убрали адрес — доступ пропадает сразу, а не через месяц, когда
 * истечёт сессия. Заодно один человек с одной сессией открывает все свои
 * приложения, не вводя код в каждом.
 */
export const staffSessions = pgTable('staff_sessions', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  userAgent: text('user_agent'),
  ip: text('ip'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index('staff_sessions_email_idx').on(t.email)])

/** Conversations follow business resources, retaining history when an app is composed again. */
export const conversations = pgTable('conversations', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** Origin is informational. Its deletion clears only app_id (see SQL migration), preserving business ownership. */
  appId: text('app_id'),
  kind: text('kind').$type<'record' | 'general'>().notNull().default('record'),
  moduleId: text('module_id'),
  tableId: text('table_id'),
  rowId: text('row_id'),
  customerId: text('customer_id').notNull(),
  closedAt: timestamp('closed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('conversations_owned_key').on(t.workspaceId, t.id),
  uniqueIndex('conversations_resource_customer_key').on(t.workspaceId, t.tableId, t.rowId, t.customerId),
  uniqueIndex('conversations_general_customer_key').on(t.workspaceId, t.customerId).where(sql`${t.kind} = 'general'`),
  check('conversations_kind_target_check', sql`(${t.kind} = 'record' and ${t.moduleId} is not null and ${t.tableId} is not null and ${t.rowId} is not null) or (${t.kind} = 'general' and ${t.moduleId} is null and ${t.tableId} is null and ${t.rowId} is null)`),
  foreignKey({ columns: [t.workspaceId, t.appId], foreignColumns: [apps.workspaceId, apps.id] }).onDelete('set null'),
  foreignKey({ columns: [t.workspaceId, t.tableId], foreignColumns: [tables.workspaceId, tables.id] }).onDelete('cascade'),
  foreignKey({ columns: [t.tableId, t.rowId], foreignColumns: [rows.tableId, rows.id] }).onDelete('cascade'),
  foreignKey({ columns: [t.workspaceId, t.customerId], foreignColumns: [businessCustomers.workspaceId, businessCustomers.id] }).onDelete('cascade'),
])

/** General client questions require an explicit business-level operator grant. */
export const generalMessageOperators = pgTable('general_message_operators', {
  workspaceId: text('workspace_id').notNull(),
  userId: text('user_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.userId] }),
  foreignKey({ columns: [t.workspaceId, t.userId], foreignColumns: [workspaceMembers.workspaceId, workspaceMembers.userId] }).onDelete('cascade'),
])

/** Per-person watermarks; module grants are still checked on every read. */
export const conversationReads = pgTable('conversation_reads', {
  workspaceId: text('workspace_id').notNull(),
  conversationId: text('conversation_id').notNull(),
  actorId: text('actor_id').notNull(),
  sequence: bigint('sequence', { mode: 'number' }).notNull().default(0),
}, t => [
  primaryKey({ columns: [t.workspaceId, t.conversationId, t.actorId] }),
  foreignKey({ columns: [t.workspaceId, t.conversationId], foreignColumns: [conversations.workspaceId, conversations.id] }).onDelete('cascade'),
])

export const conversationMessages = pgTable('conversation_messages', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  conversationId: text('conversation_id').notNull(),
  sequence: bigserial('sequence', { mode: 'number' }).notNull(),
  authorId: text('author_id').notNull(),
  authorKind: text('author_kind').notNull(),
  authorName: text('author_name').notNull(),
  requestId: text('request_id').notNull(),
  body: text('body').notNull(),
  version: integer('version').notNull().default(0),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('conversation_messages_owned_key').on(t.workspaceId, t.id),
  uniqueIndex('conversation_messages_retry_key').on(t.conversationId, t.authorId, t.requestId),
  index('conversation_messages_page_idx').on(t.conversationId, t.sequence),
  index('conversation_messages_workspace_idx').on(t.workspaceId),
  foreignKey({ columns: [t.workspaceId, t.conversationId], foreignColumns: [conversations.workspaceId, conversations.id] }).onDelete('cascade'),
])

/** Original text is visible only to its author and the business owner through the authorized API. */
export const conversationRevisions = pgTable('conversation_revisions', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  messageId: text('message_id').notNull(),
  version: integer('version').notNull(),
  body: text('body').notNull(),
  operation: text('operation').notNull(),
  actorId: text('actor_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('conversation_revisions_version_key').on(t.messageId, t.version),
  foreignKey({ columns: [t.workspaceId, t.messageId], foreignColumns: [conversationMessages.workspaceId, conversationMessages.id] }).onDelete('cascade'),
])

/** Internal staff notes are a separate data source and never join client message responses. */
export const conversationNotes = pgTable('conversation_notes', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  conversationId: text('conversation_id').notNull(),
  authorId: text('author_id').notNull(),
  authorName: text('author_name').notNull(),
  body: text('body').notNull(),
  requestId: text('request_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex('conversation_notes_retry_key').on(t.conversationId, t.authorId, t.requestId),
  index('conversation_notes_page_idx').on(t.conversationId, t.createdAt),
  index('conversation_notes_workspace_idx').on(t.workspaceId),
  foreignKey({ columns: [t.workspaceId, t.conversationId], foreignColumns: [conversations.workspaceId, conversations.id] }).onDelete('cascade'),
])

export const attachments = pgTable('attachments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  key: text('key').notNull(),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  width: integer('width'),
  height: integer('height'),
  uploadedBy: text('uploaded_by'),
  /**
   * Pending/deleting/scanning/blocked objects remain tracked until cleaned up.
   * ready — available; scanning — antivirus in progress; blocked — infected (object removed).
   */
  state: text('state').notNull().default('ready'),
  /** pending | clean | infected | skipped — antivirus outcome for the upload. */
  scanStatus: text('scan_status').notNull().default('clean'),
  /**
   * Где файл используется. Заполняется при сохранении ячейки и нужно не для
   * учёта, а для прав: по ссылке из файла находится строка, и доступ к файлу
   * решается тем же правилом, что доступ к строке.
   */
  tableId: text('table_id'),
  rowId: text('row_id'),
  fieldId: text('field_id'),
  conversationId: text('conversation_id'),
  messageId: text('message_id'),
  /** Файл, на который не сослалась ни одна ячейка, собирается уборщиком. */
  referenced: boolean('referenced').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('attachments_key_key').on(t.key),
  index('attachments_workspace_idx').on(t.workspaceId),
  index('attachments_row_idx').on(t.rowId),
  index('attachments_message_idx').on(t.messageId),
  foreignKey({ columns: [t.workspaceId, t.conversationId], foreignColumns: [conversations.workspaceId, conversations.id] }).onDelete('cascade'),
  foreignKey({ columns: [t.workspaceId, t.messageId], foreignColumns: [conversationMessages.workspaceId, conversationMessages.id] }).onDelete('cascade'),
])

/**
 * Расход пространства: сколько строк, таблиц, приложений и файлов.
 *
 * Снимок, а не живой счётчик. Считать `count(*)` по всем строкам при каждой
 * проверке тарифа — дорого; держать инкремент в каждом месте, где строка
 * появляется, — ненадёжно: таких мест шесть, и шесть шансов забыть означают,
 * что рано или поздно счётчик разойдётся с правдой и никому об этом
 * не скажет. Разошедшийся счётчик хуже пересчитанного.
 *
 * Поэтому здесь лежит результат полного пересчёта, а знает, как считать,
 * ровно одно место в коде. Пересчёт запускается при открытии страницы
 * расхода, после импорта, после разворачивания шаблона и вручную.
 *
 * Когда появятся ограничения, отсюда же берётся быстрый ответ: далеко
 * от потолка — верим снимку, близко — пересчитываем начисто.
 */
export const workspaceUsage = pgTable('workspace_usage', {
  workspaceId: text('workspace_id')
    .primaryKey()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  /** Строки пользовательских таблиц. Служебные сущности сюда не входят. */
  rows: integer('rows').notNull().default(0),
  tables: integer('tables').notNull().default(0),
  /** Только опубликованные: черновик потолок не расходует. */
  publishedApps: integer('published_apps').notNull().default(0),
  /** Байты, а не мегабайты: округлять будем при показе, не при учёте. */
  fileBytes: bigint('file_bytes', { mode: 'number' }).notNull().default(0),
  /** Считается для статистики. На стоимость не влияет и влиять не должен. */
  appUsers: integer('app_users').notNull().default(0),
  /** Когда пересчитано. По нему видно, насколько снимку можно верить. */
  countedAt: timestamp('counted_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Заявки, ожидающие подтверждения почты.
 *
 * Отдельная таблица, а не строка в рабочей таблице: неподтверждённая заявка
 * не должна попадать ни в сводки, ни в списки, ни в журнал изменений. До тех
 * пор, пока человек не подтвердил свою почту, записи не существует.
 *
 * Прав здесь не хранится **намеренно**. Ни роли, ни списка полей: за время,
 * пока человек ищет письмо, владелец мог убрать поле или закрыть форму, и
 * доверять тому, что было позволено десять минут назад, нельзя. После входа
 * всё считается заново по текущему определению приложения.
 *
 * Подготовлено под подключение рассылки и пока никем не заполняется.
 */
export const pendingSubmissions = pgTable('pending_submissions', {
  /** Криптослучайный одноразовый ключ: он же ссылка в письме. */
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  /** Экран-форма, с которого пришли: по нему пересчитываются права. */
  screenId: text('screen_id').notNull(),
  tableId: text('table_id').notNull(),
  /** Что человек ввёл. Сырые значения, ещё не приведённые к типам колонок. */
  values: jsonb('values').notNull(),
  /** Почта, которую он указал для подтверждения. */
  email: text('email').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  /** Проставляется при использовании: ключ одноразовый. */
  usedAt: timestamp('used_at', { withTimezone: true }),
}, (t) => [
  index('pending_submissions_app_idx').on(t.appId),
  index('pending_submissions_expires_idx').on(t.expiresAt),
])

/**
 * Что уже импортировано.
 *
 * Строка на лист книги. Нужна ровно для одного: повтор не должен задваивать
 * данные. Импорт — это сотни строк одним нажатием, и здесь дороже всего
 * ошибиться дважды: связь оборвалась после записи, но до ответа, человек
 * нажал ещё раз — и в таблице два комплекта, которые потом разбирают руками.
 *
 * Ключ приходит от клиента (`runId` на запуск импорта, имя листа внутри него)
 * и вставляется в той же транзакции, что и сами строки. Второй заход упирается
 * в уникальный индекс, ничего не пишет и получает результат первого: какая
 * таблица и сколько строк. Так же гасится и двойное нажатие — второй запрос
 * ждёт первого на блокировке индекса.
 *
 * Не откатилось — не записано: неудачная транзакция уносит и эту строку,
 * поэтому повтор после ошибки разрешён и нужен.
 */
export const importRuns = pgTable('import_runs', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** Один запуск импорта: книга, выбранная человеком, и её листы. */
  runId: text('run_id').notNull(),
  /** Имя листа книги или имя файла CSV. */
  sheet: text('sheet').notNull(),
  /** Куда легло. Таблицу могли потом удалить — ссылку это не держит. */
  tableId: text('table_id').references(() => tables.id, { onDelete: 'set null' }),
  tableName: text('table_name').notNull(),
  /** `create` — таблица создана импортом, `append` — строки дописаны. */
  mode: text('mode').notNull(),
  added: integer('added').notNull(),
  actorId: text('actor_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('import_runs_key_idx').on(t.workspaceId, t.runId, t.sheet),
  index('import_runs_workspace_idx').on(t.workspaceId, t.createdAt),
])

// --- Подписка и платежи ------------------------------------------------------

/**
 * Оплаченный тариф пространства.
 *
 * Отдельно от `workspaces.plan` намеренно. В `plan` лежит тариф, который
 * действует **сейчас**, — по нему считаются потолки, и трогать его должен
 * один код. Здесь лежит то, за что заплачено: до какого числа и каким
 * платежом. Когда оплаченный срок кончается, пространство возвращается
 * на бесплатный тариф, но ничего не удаляется и не выключается: читать,
 * править и выгружать можно всегда, ограничение действует только на рост.
 *
 * Автопродления нет. Его не бывает без сохранённого способа оплаты, а это
 * отдельное согласие человека и отдельная работа с провайдером. Поле оставлено,
 * чтобы не переделывать таблицу, когда до него дойдёт дело.
 */
export const subscriptions = pgTable('subscriptions', {
  workspaceId: text('workspace_id')
    .primaryKey()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  plan: text('plan').notNull(),
  /** `active` — срок идёт, `ended` — кончился, `refunded` — деньги вернули. */
  status: text('status').notNull().default('active'),
  periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
  autoRenew: boolean('auto_renew').notNull().default(false),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Платежи за подписку.
 *
 * Запись заводится до похода к провайдеру: её идентификатор и служит ключом
 * идемпотентности, и возвращается в метаданных платежа. Поэтому повторное
 * уведомление, уведомление не по порядку и повторное нажатие кнопки приводят
 * к одному и тому же состоянию.
 *
 * Сумма хранится в копейках целым числом: рубли с копейками дробным числом —
 * это способ однажды выставить счёт на 1989,9999999 рубля.
 */
export const payments = pgTable('payments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** Тариф и срок, за которые платят. Цену берём из конфигурации, не от клиента. */
  plan: text('plan').notNull(),
  months: integer('months').notNull().default(1),
  amount: integer('amount').notNull(),
  currency: text('currency').notNull().default('RUB'),
  /** `pending` → `succeeded` | `canceled`; из `succeeded` — только в `refunded`. */
  status: text('status').notNull().default('pending'),
  /** Чем платили: `yookassa` или `test` — проверочный контур без денег. */
  provider: text('provider').notNull(),
  providerId: text('provider_id'),
  confirmationUrl: text('confirmation_url'),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  /**
   * Время последнего состояния у провайдера. По нему отбрасываются уведомления,
   * пришедшие не по порядку: сеть не обещает очерёдность.
   */
  providerAt: timestamp('provider_at', { withTimezone: true }),
  actorId: text('actor_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('payments_provider_idx').on(t.providerId),
  index('payments_workspace_idx').on(t.workspaceId, t.createdAt),
])

// --- ИИ-модели ----------------------------------------------------------------

/**
 * Подключённые владельцем сторонние ИИ-модели.
 *
 * Ключ API хранится только шифротекстом (`api_key_cipher`); в браузер уходит
 * маска из `api_key_hint`. Перед сохранением владелец обязан подтвердить риск
 * передачи данных провайдеру (152-ФЗ) — момент согласия в `risk_accepted_at`.
 */
export const aiProviders = pgTable('ai_providers', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** `openai_compatible` | `anthropic` | `gemini` */
  kind: text('kind').notNull(),
  label: text('label').notNull(),
  model: text('model').notNull(),
  /** Базовый URL для OpenAI-совместимых шлюзов. */
  baseUrl: text('base_url'),
  apiKeyCipher: text('api_key_cipher').notNull(),
  /** Последние символы ключа для маски «••••ab12». */
  apiKeyHint: text('api_key_hint').notNull(),
  riskAcceptedAt: timestamp('risk_accepted_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('ai_providers_workspace_idx').on(t.workspaceId, t.createdAt),
])

/**
 * Какую модель использует пространство: встроенный GigaChat или свою.
 *
 * Когда `source = custom` и указан `active_provider_id`, лимит встроенной
 * модели не применяется. Переключение обратно на `builtin` — в любой момент.
 */
export const workspaceAiSettings = pgTable('workspace_ai_settings', {
  workspaceId: text('workspace_id')
    .primaryKey()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  /** `builtin` | `custom` */
  source: text('source').notNull().default('builtin'),
  activeProviderId: text('active_provider_id').references(() => aiProviders.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/**
 * Расход встроенной модели за календарный месяц (ключ периода — YYYY-MM, Москва).
 *
 * Считаются только вызовы GigaChat. Своя модель пространство сюда не пишет.
 */
export const aiUsagePeriods = pgTable('ai_usage_periods', {
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  periodKey: text('period_key').notNull(),
  requestsUsed: integer('requests_used').notNull().default(0),
  tokensUsed: integer('tokens_used').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.workspaceId, t.periodKey], name: 'ai_usage_periods_pk' }),
  index('ai_usage_periods_workspace_idx').on(t.workspaceId),
])

/**
 * История ИИ-чата конструктора: одно сообщение на строку, привязка к
 * приложению через составной FK (workspace_id, app_id).
 *
 * `proposal` — JSON предложения (clarify | change); статус применения
 * хранится рядом, чтобы после перезагрузки показать «Применено».
 */
export const aiBuilderMessages = pgTable('ai_builder_messages', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  appId: text('app_id').notNull(),
  /** `user` | `assistant` */
  role: text('role').notNull(),
  content: text('content').notNull(),
  proposal: jsonb('proposal'),
  /** `none` | `pending` | `applied` | `dismissed` */
  proposalStatus: text('proposal_status').notNull().default('none'),
  sequence: integer('sequence').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  foreignKey({
    name: 'ai_builder_messages_owned_app_fk',
    columns: [t.workspaceId, t.appId],
    foreignColumns: [apps.workspaceId, apps.id],
  }).onDelete('cascade'),
  uniqueIndex('ai_builder_messages_app_seq_key').on(t.appId, t.sequence),
  index('ai_builder_messages_app_idx').on(t.appId, t.sequence),
])

/**
 * Гостевой черновик с лендинга: текст + опциональный файл, один ответ ИИ.
 * Живёт 24 часа, после входа claim создаёт приложение и импортирует таблицу.
 */
export const guestAiDrafts = pgTable('guest_ai_drafts', {
  id: text('id').primaryKey(),
  /** HMAC-SHA256 токена claim; сам токен отдаём один раз при создании. */
  claimTokenHash: text('claim_token_hash').notNull(),
  text: text('text').notNull(),
  fileName: text('file_name'),
  fileMime: text('file_mime'),
  /** Base64 содержимого файла (до 15 МБ исходника). */
  fileContent: text('file_content'),
  sheetPreview: jsonb('sheet_preview'),
  assistantMessage: text('assistant_message'),
  assistantProposal: jsonb('assistant_proposal'),
  aiReplied: boolean('ai_replied').notNull().default(false),
  createdIpHash: text('created_ip_hash').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  claimedAt: timestamp('claimed_at', { withTimezone: true }),
  claimedWorkspaceId: text('claimed_workspace_id'),
  claimedAppId: text('claimed_app_id'),
}, (t) => [
  index('guest_ai_drafts_expires_idx').on(t.expiresAt),
  index('guest_ai_drafts_ip_idx').on(t.createdIpHash, t.createdAt),
])

/** Глобальный суточный счётчик гостевых ответов ИИ (ключ — YYYY-MM-DD, Москва). */
export const guestAiDaily = pgTable('guest_ai_daily', {
  dayKey: text('day_key').primaryKey(),
  repliesUsed: integer('replies_used').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})

/** Почасовой лимит черновиков с одного IP. */
export const guestAiIpHourly = pgTable('guest_ai_ip_hourly', {
  ipHash: text('ip_hash').notNull(),
  hourKey: text('hour_key').notNull(),
  draftsCreated: integer('drafts_created').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.ipHash, t.hourKey], name: 'guest_ai_ip_hourly_pk' }),
])

// --- Оплата в приложениях (магазин ЮKassa владельца) ---------------------------

/**
 * Подключение магазина ЮKassa к приложению.
 * Секретный ключ — только шифротекст (AES-GCM, тот же контур, что AI_SECRETS_KEY).
 */
export const appPaymentShops = pgTable('app_payment_shops', {
  appId: text('app_id').primaryKey().references(() => apps.id, { onDelete: 'cascade' }),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  shopId: text('shop_id').notNull(),
  secretCipher: text('secret_cipher').notNull(),
  secretHint: text('secret_hint').notNull(),
  /** `test` | `live` | `unknown` — по префиксу ключа, без показа самого ключа. */
  keyMode: text('key_mode').notNull().default('unknown'),
  /** Передавать receipt при создании платежа (фискализация магазина). */
  fiscalEnabled: boolean('fiscal_enabled').notNull().default(false),
  lastCheckOk: boolean('last_check_ok'),
  lastCheckAt: timestamp('last_check_at', { withTimezone: true }),
  /** Последний принятый webhook (для мягкого предупреждения). */
  lastWebhookAt: timestamp('last_webhook_at', { withTimezone: true }),
  connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('app_payment_shops_workspace_idx').on(t.workspaceId),
])

/**
 * Платежи клиентов внутри приложения (не подписка платформы).
 * id = Idempotence-Key у ЮKassa.
 */
export const appPayments = pgTable('app_payments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  tableId: text('table_id').notNull(),
  rowId: text('row_id').notNull(),
  /** Полная сумма заказа в копейках. */
  amount: integer('amount').notNull(),
  /** Сколько списываем сейчас (полная или предоплата). */
  chargeAmount: integer('charge_amount').notNull(),
  currency: text('currency').notNull().default('RUB'),
  /** `full` | `prepay_percent` | `prepay_fixed` */
  mode: text('mode').notNull().default('full'),
  /** `pending` | `succeeded` | `canceled` | `refunded` */
  status: text('status').notNull().default('pending'),
  provider: text('provider').notNull().default('yookassa'),
  providerId: text('provider_id'),
  confirmationUrl: text('confirmation_url'),
  description: text('description'),
  receiptSent: boolean('receipt_sent').notNull().default(false),
  paidAt: timestamp('paid_at', { withTimezone: true }),
  providerAt: timestamp('provider_at', { withTimezone: true }),
  actorId: text('actor_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('app_payments_provider_idx').on(t.providerId),
  index('app_payments_app_idx').on(t.appId, t.createdAt),
  index('app_payments_row_idx').on(t.tableId, t.rowId),
])

/**
 * Outbox доменных событий для движка сценариев (уведомления).
 */
export const domainEvents = pgTable('domain_events', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  /** Например `app_payment.succeeded` / `row.created`. */
  type: text('type').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  /** null — ещё не забрано движком сценариев. */
  processedAt: timestamp('processed_at', { withTimezone: true }),
}, (t) => [
  index('domain_events_pending_idx').on(t.workspaceId, t.processedAt, t.createdAt),
  index('domain_events_type_idx').on(t.type, t.createdAt),
])

// --- Уведомления: каналы, рецепты, лог, отложенные задачи --------------------

/** Каналы доставки уведомлений приложения (email / Telegram). */
export const appNotificationChannels = pgTable('app_notification_channels', {
  appId: text('app_id').primaryKey().references(() => apps.id, { onDelete: 'cascade' }),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  emailEnabled: boolean('email_enabled').notNull().default(false),
  telegramEnabled: boolean('telegram_enabled').notNull().default(false),
  /** AES-GCM шифротекст токена бота (AI_SECRETS_KEY). */
  telegramBotTokenCipher: text('telegram_bot_token_cipher'),
  telegramBotTokenHint: text('telegram_bot_token_hint'),
  /** chat_id владельца для исходящих сообщений. */
  telegramChatId: text('telegram_chat_id'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('app_notification_channels_workspace_idx').on(t.workspaceId),
])

/** Готовый рецепт уведомления (один на kind в приложении). */
export const appNotificationRecipes = pgTable('app_notification_recipes', {
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  enabled: boolean('enabled').notNull().default(false),
  channel: text('channel').notNull().default('email'),
  params: jsonb('params').notNull().default({}),
  template: text('template').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('app_notification_recipes_kind_key').on(t.appId, t.kind),
  index('app_notification_recipes_app_idx').on(t.appId),
])

/** Лог отправок (идемпотентность по ключу). */
export const appNotificationDeliveries = pgTable('app_notification_deliveries', {
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  recipeId: text('recipe_id').references(() => appNotificationRecipes.id, { onDelete: 'set null' }),
  channel: text('channel').notNull(),
  status: text('status').notNull(),
  error: text('error'),
  recipientHint: text('recipient_hint'),
  preview: text('preview'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex('app_notification_deliveries_idem_key').on(t.idempotencyKey),
  index('app_notification_deliveries_app_idx').on(t.appId, t.createdAt),
])

/** Отложенные задачи (напоминания, проверка предоплаты). */
export const appNotificationJobs = pgTable('app_notification_jobs', {
  id: text('id').primaryKey(),
  appId: text('app_id').notNull().references(() => apps.id, { onDelete: 'cascade' }),
  workspaceId: text('workspace_id').notNull().references(() => workspaces.id, { onDelete: 'cascade' }),
  recipeId: text('recipe_id').notNull().references(() => appNotificationRecipes.id, { onDelete: 'cascade' }),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull().default({}),
  readyAt: timestamp('ready_at', { withTimezone: true }).notNull(),
  status: text('status').notNull().default('queued'),
  attempts: integer('attempts').notNull().default(0),
  lastError: text('last_error'),
  idempotencyKey: text('idempotency_key').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
}, (t) => [
  uniqueIndex('app_notification_jobs_idem_key').on(t.idempotencyKey),
  index('app_notification_jobs_ready_idx').on(t.status, t.readyAt),
])
