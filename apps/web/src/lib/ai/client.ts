import { AI_BUILTIN_MODEL_NAME, type AiMessage, type AiProviderKind } from '@tableapp/schema'
import { AiError } from './errors'
import { anthropicAdapter } from './providers/anthropic'
import { geminiAdapter } from './providers/gemini'
import { gigachatAdapter, gigachatConfigured } from './providers/gigachat'
import { mockAdapter, mockAllowed } from './providers/mock'
import { openaiCompatibleAdapter } from './providers/openai-compatible'
import type { AiTransportKind, ProviderChatResult } from './providers/types'
import { decryptProviderKey, loadAiSettings } from './settings'
import { commitAiTokens, releaseAiRequest, reserveAiRequest } from './usage'

export type CompleteChatOptions = {
  messages: AiMessage[]
  maxTokens?: number
  temperature?: number
  /**
   * Не учитывать лимит встроенной модели (служебные проверки «Проверить подключение»
   * для своей модели). Для GigaChat тестовый вызов лимит всё же тратит —
   * иначе владельцу казалось бы, что лимит бесконечный.
   */
  skipBuiltinLimit?: boolean
}

export type CompleteChatResult = ProviderChatResult & {
  transport: AiTransportKind
  billedBuiltin: boolean
}

const ESTIMATE_TOKENS = 256

function adapterFor(kind: AiProviderKind) {
  switch (kind) {
    case 'openai_compatible':
      return openaiCompatibleAdapter
    case 'anthropic':
      return anthropicAdapter
    case 'gemini':
      return geminiAdapter
  }
}

/**
 * Единая точка вызова ИИ для продукта.
 *
 * Выбирает встроенный GigaChat или активную свою модель, при встроенной —
 * резервирует лимит, вызывает адаптер, дописывает фактические токены.
 */
export async function completeChat(
  workspaceId: string,
  options: CompleteChatOptions,
): Promise<CompleteChatResult> {
  if (!options.messages.length) {
    throw new AiError('INVALID_INPUT', 'Нужно хотя бы одно сообщение')
  }

  const settings = await loadAiSettings(workspaceId)

  if (settings.source === 'custom' && settings.activeProviderId) {
    const provider = await decryptProviderKey(workspaceId, settings.activeProviderId)
    const adapter = adapterFor(provider.kind)
    try {
      const result = await adapter.chat({
        messages: options.messages,
        model: provider.model,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        maxTokens: options.maxTokens,
        temperature: options.temperature,
      })
      return { ...result, transport: provider.kind, billedBuiltin: false }
    } catch (error) {
      if (error instanceof AiError) throw error
      throw new AiError(
        'PROVIDER_ERROR',
        'Своя модель не ответила. Проверьте подключение в настройках «ИИ-модель».',
        error,
      )
    }
  }

  // Built-in path
  if (!settings.builtin.available) {
    throw new AiError(
      'NOT_CONFIGURED',
      settings.builtin.reason ?? 'Встроенная модель недоступна.',
    )
  }

  let reservation: { periodKey: string } | null = null
  if (!options.skipBuiltinLimit) {
    reservation = await reserveAiRequest(workspaceId, ESTIMATE_TOKENS)
  }

  try {
    const useMock = !gigachatConfigured() && mockAllowed()
    const adapter = useMock ? mockAdapter : gigachatAdapter
    const result = await adapter.chat({
      messages: options.messages,
      model: AI_BUILTIN_MODEL_NAME,
      apiKey: '',
      maxTokens: options.maxTokens,
      temperature: options.temperature,
    })
    if (reservation) {
      await commitAiTokens(
        workspaceId,
        reservation.periodKey,
        ESTIMATE_TOKENS,
        Math.max(1, result.usage.totalTokens),
      )
    }
    return {
      ...result,
      transport: useMock ? 'mock' : 'gigachat',
      billedBuiltin: Boolean(reservation),
    }
  } catch (error) {
    if (reservation) {
      await releaseAiRequest(workspaceId, reservation.periodKey, ESTIMATE_TOKENS)
    }
    if (error instanceof AiError) throw error
    throw new AiError(
      'PROVIDER_ERROR',
      'Встроенная модель не ответила. Попробуйте позже или подключите свою.',
      error,
    )
  }
}

/** Короткий тестовый вызов для кнопки «Проверить подключение». */
export async function testConnection(
  workspaceId: string,
  target: { type: 'builtin' } | { type: 'provider'; providerId: string } | {
    type: 'draft'
    kind: AiProviderKind
    model: string
    baseUrl?: string | null
    apiKey: string
  },
): Promise<{ ok: true; model: string; preview: string } | { ok: false; error: string }> {
  try {
    if (target.type === 'builtin') {
      const result = await completeChat(workspaceId, {
        messages: [{ role: 'user', content: 'Ответь одним словом: работает' }],
        maxTokens: 32,
        temperature: 0,
      })
      return { ok: true, model: result.model, preview: result.content.slice(0, 160) }
    }

    if (target.type === 'provider') {
      const provider = await decryptProviderKey(workspaceId, target.providerId)
      const adapter = adapterFor(provider.kind)
      const result = await adapter.chat({
        messages: [{ role: 'user', content: 'Ответь одним словом: работает' }],
        model: provider.model,
        baseUrl: provider.baseUrl,
        apiKey: provider.apiKey,
        maxTokens: 32,
        temperature: 0,
      })
      return { ok: true, model: result.model, preview: result.content.slice(0, 160) }
    }

    const adapter = adapterFor(target.kind)
    const result = await adapter.chat({
      messages: [{ role: 'user', content: 'Ответь одним словом: работает' }],
      model: target.model,
      baseUrl: target.baseUrl,
      apiKey: target.apiKey,
      maxTokens: 32,
      temperature: 0,
    })
    return { ok: true, model: result.model, preview: result.content.slice(0, 160) }
  } catch (error) {
    const message = error instanceof AiError
      ? error.message
      : 'Не удалось проверить подключение'
    return { ok: false, error: message }
  }
}
