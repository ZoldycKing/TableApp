import { z } from 'zod'
import type { PlanId } from './plans'

/** Планы, в которые входит приём оплаты в приложениях (дорогие тарифы). */
export const APP_PAYMENTS_PLANS: readonly PlanId[] = ['business', 'scale'] as const

/** Статусы оплаты в записи таблицы (поле «Оплата»). */
export const APP_PAYMENT_ROW_STATUSES = [
  'unpaid',
  'pending',
  'prepaid',
  'paid',
  'canceled',
  'refunded',
] as const
export type AppPaymentRowStatus = (typeof APP_PAYMENT_ROW_STATUSES)[number]

export const APP_PAYMENT_ROW_STATUS_LABELS: Record<AppPaymentRowStatus, string> = {
  unpaid: 'Не оплачено',
  pending: 'Ожидает оплаты',
  prepaid: 'Предоплата внесена',
  paid: 'Оплачено',
  canceled: 'Отменено',
  refunded: 'Возврат',
}

/** Синонимы ярлыков → канонический статус. */
export const APP_PAYMENT_ROW_STATUS_ALIASES: Record<string, AppPaymentRowStatus> = {
  'не оплачено': 'unpaid',
  'ожидает оплаты': 'pending',
  'предоплата внесена': 'prepaid',
  предоплата: 'prepaid',
  оплачено: 'paid',
  отменено: 'canceled',
  возврат: 'refunded',
}

/** Имя поля статуса в таблице (если есть — обновляем по имени). */
export const APP_PAYMENT_STATUS_FIELD_NAME = 'Оплата'

export const APP_PAYMENT_MODES = ['full', 'prepay_percent', 'prepay_fixed'] as const
export type AppPaymentMode = (typeof APP_PAYMENT_MODES)[number]

export const APP_PAYMENT_STATUSES = [
  'pending',
  'succeeded',
  'canceled',
  'refunded',
] as const
export type AppPaymentStatus = (typeof APP_PAYMENT_STATUSES)[number]

export const appPaymentShopInputSchema = z.object({
  shopId: z.string().trim().min(1).max(64),
  secretKey: z.string().trim().min(8).max(200),
  /** Передавать receipt в ЮKassa, если у магазина включена фискализация. */
  fiscalEnabled: z.boolean().default(false),
}).strict()
export type AppPaymentShopInput = z.infer<typeof appPaymentShopInputSchema>

/** Режим ключа ЮKassa: test_… / live_… */
export const APP_PAYMENT_KEY_MODES = ['test', 'live', 'unknown'] as const
export type AppPaymentKeyMode = (typeof APP_PAYMENT_KEY_MODES)[number]

export const APP_PAYMENT_KEY_MODE_LABELS: Record<AppPaymentKeyMode, string> = {
  test: 'Тестовый',
  live: 'Боевой',
  unknown: 'Не определён',
}

export const appPaymentShopPublicSchema = z.object({
  connected: z.boolean(),
  /** Идентификатор магазина целиком — не секрет. */
  shopId: z.string().nullable(),
  /** Ключ на сервере есть; в UI никогда не показываем хвост. */
  secretSaved: z.boolean(),
  keyMode: z.enum(APP_PAYMENT_KEY_MODES).nullable(),
  fiscalEnabled: z.boolean(),
  lastCheckOk: z.boolean().nullable(),
  lastCheckAt: z.string().datetime().nullable(),
  connectedAt: z.string().datetime().nullable(),
  /** Когда впервые/последний раз пришёл webhook (мягкое предупреждение, если null). */
  lastWebhookAt: z.string().datetime().nullable(),
  /** Публичный URL для кабинета ЮKassa. */
  webhookUrl: z.string().url().nullable(),
  available: z.boolean(),
  reason: z.string().nullable(),
}).strict()
export type AppPaymentShopPublic = z.infer<typeof appPaymentShopPublicSchema>

/** События, которые владелец отмечает в кабинете ЮKassa. */
export const APP_PAYMENT_WEBHOOK_EVENTS = [
  'payment.succeeded',
  'payment.canceled',
  'refund.succeeded',
] as const

export const startAppPaymentInputSchema = z.object({
  appId: z.string().min(1).max(80),
  tableId: z.string().min(1).max(80),
  rowId: z.string().min(1).max(80),
  /** Полная сумма в копейках (сервер пересчитывает предоплату). */
  amountKopecks: z.number().int().positive().max(50_000_000_00),
  mode: z.enum(APP_PAYMENT_MODES).default('full'),
  /** Для prepay_percent: 1…99. */
  prepayPercent: z.number().int().min(1).max(99).optional(),
  /** Для prepay_fixed: копейки предоплаты. */
  prepayFixedKopecks: z.number().int().positive().optional(),
  description: z.string().trim().min(1).max(250).optional(),
  returnUrl: z.string().url().max(2000).optional(),
  /** Email покупателя для чека 54-ФЗ (если fiscalEnabled). */
  customerEmail: z.string().email().max(200).optional(),
}).strict()
export type StartAppPaymentInput = z.infer<typeof startAppPaymentInputSchema>

/** Доменные события для будущего движка сценариев (PR D). */
export const APP_PAYMENT_EVENT_TYPES = [
  'app_payment.succeeded',
  'app_payment.failed',
  'app_payment.refunded',
] as const
export type AppPaymentEventType = (typeof APP_PAYMENT_EVENT_TYPES)[number]

export const appPaymentEventPayloadSchema = z.object({
  paymentId: z.string().min(1),
  appId: z.string().min(1),
  tableId: z.string().min(1),
  rowId: z.string().min(1),
  amountKopecks: z.number().int().nonnegative(),
  mode: z.enum(APP_PAYMENT_MODES),
  rowStatus: z.enum(APP_PAYMENT_ROW_STATUSES),
}).strict()
export type AppPaymentEventPayload = z.infer<typeof appPaymentEventPayloadSchema>
