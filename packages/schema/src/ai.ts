import { z } from 'zod'

/**
 * Слой ИИ-моделей.
 *
 * Встроенная модель — GigaChat (Сбер). Свои модели — OpenAI-совместимые,
 * Anthropic и Google Gemini. Форматы сообщений и учёт расхода общие;
 * конкретный HTTP-вызов живёт в серверном адаптере провайдера.
 */

export const AI_PROVIDER_KINDS = ['openai_compatible', 'anthropic', 'gemini'] as const
export type AiProviderKind = (typeof AI_PROVIDER_KINDS)[number]

export const AI_SOURCES = ['builtin', 'custom'] as const
export type AiSource = (typeof AI_SOURCES)[number]

export const AI_PROVIDER_LABELS: Record<AiProviderKind, string> = {
  openai_compatible: 'OpenAI-совместимый',
  anthropic: 'Anthropic',
  gemini: 'Google Gemini',
}

/**
 * Популярные имена моделей для Select в кабинете.
 * Значение `__custom__` — «Своё» (свободный ввод).
 */
export const AI_CUSTOM_MODEL_VALUE = '__custom__' as const

export const AI_POPULAR_MODELS: Record<Exclude<AiProviderKind, 'openai_compatible'>, { value: string; label: string }[]> = {
  anthropic: [
    { value: 'claude-sonnet-4-5', label: 'Claude Sonnet 4.5' },
    { value: 'claude-opus-4', label: 'Claude Opus 4' },
    { value: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
    { value: AI_CUSTOM_MODEL_VALUE, label: 'Своё' },
  ],
  gemini: [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro' },
    { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
    { value: AI_CUSTOM_MODEL_VALUE, label: 'Своё' },
  ],
}

export const aiProviderKindSchema = z.enum(AI_PROVIDER_KINDS)
export const aiSourceSchema = z.enum(AI_SOURCES)

export const aiMessageRoleSchema = z.enum(['system', 'user', 'assistant'])
export type AiMessageRole = z.infer<typeof aiMessageRoleSchema>

export const aiMessageSchema = z.object({
  role: aiMessageRoleSchema,
  content: z.string().min(1).max(100_000),
}).strict()
export type AiMessage = z.infer<typeof aiMessageSchema>

/** Что владелец передаёт при сохранении своей модели. Ключ никогда не уходит обратно целиком. */
export const saveAiProviderInputSchema = z.object({
  kind: aiProviderKindSchema,
  label: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  /** Нужен для OpenAI-совместимых шлюзов; у Anthropic/Gemini — опционален. */
  baseUrl: z.union([z.string().trim().url().max(500), z.literal('')]).optional(),
  apiKey: z.string().min(8).max(500),
  riskAccepted: z.literal(true),
}).strict()
export type SaveAiProviderInput = z.infer<typeof saveAiProviderInputSchema>

export const updateAiProviderInputSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(120),
  baseUrl: z.union([z.string().trim().url().max(500), z.literal('')]).optional(),
  /** Пусто — оставить прежний ключ. */
  apiKey: z.union([z.string().min(8).max(500), z.literal('')]).optional(),
  riskAccepted: z.literal(true),
}).strict()
export type UpdateAiProviderInput = z.infer<typeof updateAiProviderInputSchema>

/** Публичное описание подключённой модели: без полного ключа. */
export type AiProviderPublic = {
  id: string
  kind: AiProviderKind
  label: string
  model: string
  baseUrl: string | null
  /** Маска вида «••••ab12». */
  apiKeyMasked: string
  riskAcceptedAt: string
  createdAt: string
  updatedAt: string
}

export type AiBuiltinStatus = {
  available: boolean
  /** Почему недоступна: нет ключа окружения и нет mock-режима. */
  reason: string | null
  modelName: string
}

export type AiUsageSnapshot = {
  requestsUsed: number
  requestsLimit: number
  tokensUsed: number
  tokensLimit: number
  /** Первый день следующего периода, ISO. */
  resetsAt: string
  /** Ключ периода YYYY-MM (Москва). */
  periodKey: string
}

export type AiSettingsView = {
  source: AiSource
  activeProviderId: string | null
  builtin: AiBuiltinStatus
  usage: AiUsageSnapshot
  /** Лимит встроенной модели действует только когда source=builtin. */
  builtinLimitApplies: boolean
  providers: AiProviderPublic[]
  /** Можно ли шифровать и хранить ключи (есть AI_SECRETS_KEY). */
  secretsReady: boolean
  secretsHint: string | null
}

export const AI_BUILTIN_MODEL_NAME = 'GigaChat'
