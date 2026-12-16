import { AiError } from '../errors'
import type { AiProviderAdapter, ProviderChatInput, ProviderChatResult } from './types'

const DEFAULT_HOST = 'https://generativelanguage.googleapis.com/v1beta'

export const geminiAdapter: AiProviderAdapter = {
  kind: 'gemini',
  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const host = (input.baseUrl?.trim() || DEFAULT_HOST).replace(/\/+$/, '')
    const model = encodeURIComponent(input.model)
    const url = `${host}/models/${model}:generateContent?key=${encodeURIComponent(input.apiKey)}`

    const system = input.messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n')
    const contents = input.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }))

    if (contents.length === 0) {
      throw new AiError('INVALID_INPUT', 'Нужно хотя бы одно сообщение пользователя.')
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: {
          temperature: input.temperature ?? 0.3,
          maxOutputTokens: input.maxTokens ?? 1024,
        },
      }),
    })

    if (!response.ok) {
      const detail = await safeText(response)
      throw new AiError(
        'PROVIDER_ERROR',
        'Google Gemini не принял запрос. Проверьте ключ и имя модели.',
        { status: response.status, detail },
      )
    }

    const body = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number }
      modelVersion?: string
    }
    const content = body.candidates?.[0]?.content?.parts?.map((part) => part.text ?? '').join('').trim()
    if (!content) {
      throw new AiError('PROVIDER_ERROR', 'Google Gemini вернул пустой ответ.')
    }
    const promptTokens = body.usageMetadata?.promptTokenCount ?? 0
    const completionTokens = body.usageMetadata?.candidatesTokenCount ?? 0
    return {
      content,
      model: body.modelVersion ?? input.model,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: body.usageMetadata?.totalTokenCount ?? promptTokens + completionTokens,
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
