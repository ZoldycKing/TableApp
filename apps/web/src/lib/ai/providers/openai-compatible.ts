import { AiError } from '../errors'
import type { AiProviderAdapter, ProviderChatInput, ProviderChatResult } from './types'

/**
 * OpenAI-совместимый чат: OpenAI, DeepSeek, OpenRouter, локальные шлюзы.
 * Базовый URL + /chat/completions (или URL уже с путём /v1).
 */

function chatUrl(baseUrl: string): string {
  const trimmed = baseUrl.replace(/\/+$/, '')
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed
  if (/\/v1$/i.test(trimmed)) return `${trimmed}/chat/completions`
  return `${trimmed}/v1/chat/completions`
}

export const openaiCompatibleAdapter: AiProviderAdapter = {
  kind: 'openai_compatible',
  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const base = input.baseUrl?.trim()
    if (!base) {
      throw new AiError('INVALID_INPUT', 'Укажите базовый URL API (например https://api.openai.com).')
    }
    const response = await fetch(chatUrl(base), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${input.apiKey}`,
      },
      body: JSON.stringify({
        model: input.model,
        messages: input.messages,
        temperature: input.temperature ?? 0.3,
        max_tokens: input.maxTokens ?? 1024,
      }),
    })

    if (!response.ok) {
      const detail = await safeText(response)
      throw new AiError(
        'PROVIDER_ERROR',
        'Провайдер не принял запрос. Проверьте URL, ключ и имя модели.',
        { status: response.status, detail },
      )
    }

    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
      model?: string
    }
    const content = body.choices?.[0]?.message?.content?.trim()
    if (!content) {
      throw new AiError('PROVIDER_ERROR', 'Провайдер вернул пустой ответ.')
    }
    const promptTokens = body.usage?.prompt_tokens ?? 0
    const completionTokens = body.usage?.completion_tokens ?? 0
    return {
      content,
      model: body.model ?? input.model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: body.usage?.total_tokens ?? promptTokens + completionTokens,
      },
    }
  },
}

async function safeText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500)
  } catch {
    return ''
  }
}
