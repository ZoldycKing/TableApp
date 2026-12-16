import { z } from 'zod'

/**
 * Предложения ИИ-чата в конструкторе.
 *
 * Модель отвечает структурированным JSON; клиент применяет только
 * проверенные операции к AppV2. Невалидный вывод не коммитится.
 */

export const BUILDER_AI_EXAMPLE_PROMPTS = [
  'Собери приложение для записи клиентов к мастеру',
  'Нужен учёт заказов и статусов для небольшого магазина',
  'Добавь экран со списком клиентов и формой заявки',
  'Сделай главную с задачами команды',
] as const

export const BUILDER_AI_FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'phone',
  'email',
  'date',
  'datetime',
  'checkbox',
  'single_select',
] as const

export const builderAiOpSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('rename_app'),
    name: z.string().trim().min(1).max(200),
  }).strict(),
  z.object({
    op: z.literal('add_screen'),
    name: z.string().trim().min(1).max(120),
    makeHome: z.boolean().optional(),
  }).strict(),
  z.object({
    op: z.literal('rename_screen'),
    screenId: z.string().min(1).max(80).optional(),
    matchName: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1).max(120),
  }).strict(),
  z.object({
    op: z.literal('set_home'),
    screenId: z.string().min(1).max(80).optional(),
    matchName: z.string().trim().min(1).max(120).optional(),
  }).strict(),
  z.object({
    op: z.literal('add_collection'),
    tableId: z.string().min(1).max(80).optional(),
    tableName: z.string().trim().min(1).max(120).optional(),
    screenId: z.string().min(1).max(80).optional(),
    screenName: z.string().trim().min(1).max(120).optional(),
    newScreenName: z.string().trim().min(1).max(120).optional(),
  }).strict(),
  z.object({
    op: z.literal('add_form'),
    tableId: z.string().min(1).max(80).optional(),
    tableName: z.string().trim().min(1).max(120).optional(),
    screenId: z.string().min(1).max(80).optional(),
    screenName: z.string().trim().min(1).max(120).optional(),
    newScreenName: z.string().trim().min(1).max(120).optional(),
  }).strict(),
  z.object({
    op: z.literal('build_starter'),
    primaryTableId: z.string().min(1).max(80).optional(),
    primaryTableName: z.string().trim().min(1).max(120).optional(),
  }).strict(),
  z.object({
    op: z.literal('add_field'),
    tableId: z.string().min(1).max(80).optional(),
    tableName: z.string().trim().min(1).max(120).optional(),
    fieldName: z.string().trim().min(1).max(80),
    fieldType: z.enum(BUILDER_AI_FIELD_TYPES).default('text'),
  }).strict(),
  z.object({
    op: z.literal('add_form_input'),
    fieldId: z.string().min(1).max(80).optional(),
    fieldName: z.string().trim().min(1).max(80).optional(),
    formId: z.string().min(1).max(80).optional(),
    screenId: z.string().min(1).max(80).optional(),
  }).strict(),
])
export type BuilderAiOp = z.infer<typeof builderAiOpSchema>

export const builderAiProposalSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('clarify'),
    question: z.string().trim().min(1).max(800),
    chips: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
  }).strict(),
  z.object({
    kind: z.literal('change'),
    summary: z.string().trim().min(1).max(1200),
    operations: z.array(builderAiOpSchema).min(1).max(20),
  }).strict(),
])
export type BuilderAiProposal = z.infer<typeof builderAiProposalSchema>

export const builderAiReplySchema = z.object({
  message: z.string().trim().min(1).max(4000),
  proposal: builderAiProposalSchema.nullable().optional(),
}).strict()
export type BuilderAiReply = z.infer<typeof builderAiReplySchema>

export const builderAiChatRoleSchema = z.enum(['user', 'assistant'])
export type BuilderAiChatRole = z.infer<typeof builderAiChatRoleSchema>

export type BuilderAiChatMessage = {
  id: string
  role: BuilderAiChatRole
  content: string
  proposal: BuilderAiProposal | null
  /** applied | pending | none */
  proposalStatus: 'none' | 'pending' | 'applied' | 'dismissed'
  createdAt: string
}
