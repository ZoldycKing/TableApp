import { z } from 'zod'

/** Каналы доставки (SMS вне объёма). */
export const NOTIFICATION_CHANNELS = ['email', 'telegram'] as const
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number]

export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannel, string> = {
  email: 'Email',
  telegram: 'Telegram',
}

/** Готовые рецепты — без конструктора. */
export const NOTIFICATION_RECIPE_KINDS = [
  'reminder_before',
  'request_prepay',
  'owner_payment',
] as const
export type NotificationRecipeKind = (typeof NOTIFICATION_RECIPE_KINDS)[number]

export const NOTIFICATION_RECIPE_META: Record<
  NotificationRecipeKind,
  { title: string; hint: string; defaultTemplate: string; defaultChannel: NotificationChannel }
> = {
  reminder_before: {
    title: 'Напоминание клиенту до записи',
    hint: 'Письмо или сообщение за выбранное число часов до времени записи.',
    defaultTemplate: 'Напоминание: запись {{title}} {{when}}. Ждём вас!',
    defaultChannel: 'email',
  },
  request_prepay: {
    title: 'Запрос предоплаты после создания записи',
    hint: 'Сообщение клиенту сразу после создания записи.',
    defaultTemplate: 'Здравствуйте! Внесите предоплату за запись {{title}} {{when}}.',
    defaultChannel: 'email',
  },
  owner_payment: {
    title: 'Уведомление владельцу о полученной оплате',
    hint: 'Сообщение владельцу, когда платёж успешно получен.',
    defaultTemplate: 'Оплата получена: {{amount}} за {{title}}.',
    defaultChannel: 'telegram',
  },
}

/** Доменные события outbox для движка сценариев. */
export const NOTIFICATION_EVENT_TYPES = [
  'row.created',
  'row.updated',
  'app_payment.succeeded',
  'app_payment.failed',
  'app_payment.refunded',
  'appointment.approaching',
  'prepay.unpaid',
] as const
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number]

export const NOTIFICATION_DELIVERY_STATUSES = ['sent', 'failed', 'skipped'] as const
export type NotificationDeliveryStatus = (typeof NOTIFICATION_DELIVERY_STATUSES)[number]

export const NOTIFICATION_JOB_STATUSES = ['queued', 'succeeded', 'failed'] as const
export type NotificationJobStatus = (typeof NOTIFICATION_JOB_STATUSES)[number]

/** Инлайн-чипы шаблона (как описание платежа). */
export const NOTIFICATION_TEMPLATE_TOKENS = [
  { key: 'title', label: 'Название' },
  { key: 'when', label: 'Когда' },
  { key: 'amount', label: 'Сумма' },
  { key: 'client', label: 'Клиент' },
] as const
export type NotificationTemplateToken = (typeof NOTIFICATION_TEMPLATE_TOKENS)[number]['key']

export function notificationTokenMarker(key: string): string {
  return `{{${key}}}`
}

export const notificationRecipeParamsSchema = z.object({
  /** Часы до записи для reminder_before (1…168). */
  hoursBefore: z.number().int().min(1).max(168).optional(),
  /** Поле даты/времени записи; если нет — ищем datetime/date в таблице. */
  whenFieldId: z.string().min(1).max(80).optional(),
  /** Email/телефон клиента в записи. */
  clientFieldId: z.string().min(1).max(80).optional(),
  /** Поле названия. */
  titleFieldId: z.string().min(1).max(80).optional(),
}).strict()
export type NotificationRecipeParams = z.infer<typeof notificationRecipeParamsSchema>

export const notificationRecipePublicSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(NOTIFICATION_RECIPE_KINDS),
  enabled: z.boolean(),
  channel: z.enum(NOTIFICATION_CHANNELS),
  params: notificationRecipeParamsSchema,
  template: z.string().min(1).max(2000),
  updatedAt: z.string().datetime(),
}).strict()
export type NotificationRecipePublic = z.infer<typeof notificationRecipePublicSchema>

export const notificationChannelsPublicSchema = z.object({
  emailEnabled: z.boolean(),
  /** Email владельца пространства — куда уходят письма владельцу. */
  ownerEmail: z.string().email().nullable(),
  telegramEnabled: z.boolean(),
  telegramConfigured: z.boolean(),
  telegramHint: z.string().nullable(),
  telegramChatId: z.string().nullable(),
  secretsReady: z.boolean(),
}).strict()
export type NotificationChannelsPublic = z.infer<typeof notificationChannelsPublicSchema>

export const notificationDeliveryPublicSchema = z.object({
  id: z.string().min(1),
  recipeKind: z.enum(NOTIFICATION_RECIPE_KINDS).nullable(),
  channel: z.enum(NOTIFICATION_CHANNELS),
  status: z.enum(NOTIFICATION_DELIVERY_STATUSES),
  error: z.string().nullable(),
  recipientHint: z.string().nullable(),
  preview: z.string().nullable(),
  createdAt: z.string().datetime(),
}).strict()
export type NotificationDeliveryPublic = z.infer<typeof notificationDeliveryPublicSchema>

export const notificationSettingsPublicSchema = z.object({
  channels: notificationChannelsPublicSchema,
  recipes: z.array(notificationRecipePublicSchema),
  deliveries: z.array(notificationDeliveryPublicSchema),
}).strict()
export type NotificationSettingsPublic = z.infer<typeof notificationSettingsPublicSchema>

export const saveNotificationChannelsInputSchema = z.object({
  emailEnabled: z.boolean(),
  telegramEnabled: z.boolean(),
  /** Новый токен бота; пусто — оставить прежний. */
  telegramBotToken: z.string().trim().min(20).max(200).optional(),
  telegramChatId: z.string().trim().min(1).max(64).nullable().optional(),
}).strict()
export type SaveNotificationChannelsInput = z.infer<typeof saveNotificationChannelsInputSchema>

export const saveNotificationRecipeInputSchema = z.object({
  kind: z.enum(NOTIFICATION_RECIPE_KINDS),
  enabled: z.boolean(),
  channel: z.enum(NOTIFICATION_CHANNELS),
  params: notificationRecipeParamsSchema.default({}),
  template: z.string().trim().min(1).max(2000),
}).strict()
export type SaveNotificationRecipeInput = z.infer<typeof saveNotificationRecipeInputSchema>

/** Подпись «за N часов» с полным плюралом. */
export function hoursBeforePhrase(hours: number): string {
  const n = Math.abs(Math.trunc(hours))
  const mod10 = n % 10
  const mod100 = n % 100
  let unit = 'часов'
  if (mod10 === 1 && mod100 !== 11) unit = 'час'
  else if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) unit = 'часа'
  return `за ${n} ${unit}`
}
