import { AiError } from '../errors'
import type { AiProviderAdapter, ProviderChatInput, ProviderChatResult } from './types'

const DEFAULT_URL = 'https://api.anthropic.com/v1/messages'

export const anthropicAdapter: AiProviderAdapter = {
  kind: 'anthropic',
  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const url = input.baseUrl?.trim()
      ? input.baseUrl.replace(/\/+$/, '') + (input.baseUrl.includes('/messages') ? '' : '/v1/messages')
      : DEFAULT_URL

    const system = input.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
    const messages = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content }))

    if (messages.length === 0) {
      throw new AiError('INVALID_INPUT', 'Нужно хотя бы одно сообщение пользователя.')
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': input.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: input.model,
        max_tokens: input.maxTokens ?? 1024,
        temperature: input.temperature ?? 0.3,
        ...(system ? { system } : {}),
        messages,
      }),
    })

    if (!response.ok) {
      const detail = await safeText(response)
      throw new AiError(
        'PROVIDER_ERROR',
        'Anthropic не принял запрос. Проверьте ключ и имя модели.',
        { status: response.status, detail },
      )
    }

    const body = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>
      usage?: { input_tokens?: number; output_tokens?: number }
      model?: string
    }
    const content = body.content?.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('').trim()
    if (!content) {
      throw new AiError('PROVIDER_ERROR', 'Anthropic вернул пустой ответ.')
    }
    const promptTokens = body.usage?.input_tokens ?? 0
    const completionTokens = body.usage?.output_tokens ?? 0
    return {
      content,
      model: body.model ?? input.model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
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
