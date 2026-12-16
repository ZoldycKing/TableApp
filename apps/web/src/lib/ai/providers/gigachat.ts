import { randomUUID } from 'node:crypto'
import { AI_BUILTIN_MODEL_NAME } from '@tableapp/schema'
import { AiError } from '../errors'
import { gigachatHttpsJson } from './tls'
import type { AiProviderAdapter, ProviderChatInput, ProviderChatResult } from './types'

/**
 * GigaChat (Сбер) — встроенная модель Scatta.
 *
 * OAuth: POST ngw.devices.sberbank.ru:9443/api/v2/oauth
 * Chat:  POST api.giga.chat/v1/chat/completions
 * Scope и ключ — из окружения. Токен кэшируется до expires_at.
 * TLS — через агент с сертификатом НУЦ Минцифры.
 */

const OAUTH_URL = 'https://ngw.devices.sberbank.ru:9443/api/v2/oauth'
const CHAT_URL = 'https://api.giga.chat/v1/chat/completions'
const DEFAULT_SCOPE = 'GIGACHAT_API_PERS'

type TokenCache = { accessToken: string; expiresAt: number }
let tokenCache: TokenCache | null = null

export function gigachatConfigured(): boolean {
  return Boolean(process.env.GIGACHAT_AUTH_KEY?.trim())
}

export function gigachatScope(): string {
  return process.env.GIGACHAT_SCOPE?.trim() || DEFAULT_SCOPE
}

export function resetGigachatTokenForTests(): void {
  tokenCache = null
}

async function accessToken(): Promise<string> {
  const key = process.env.GIGACHAT_AUTH_KEY?.trim()
  if (!key) {
    throw new AiError('NOT_CONFIGURED', 'Встроенная модель GigaChat не настроена на сервере (нет GIGACHAT_AUTH_KEY).')
  }
  const skewMs = 60_000
  if (tokenCache && tokenCache.expiresAt - skewMs > Date.now()) {
    return tokenCache.accessToken
  }

  const body = new URLSearchParams({ scope: gigachatScope() }).toString()
  const response = await gigachatHttpsJson(OAUTH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      RqUID: randomUUID(),
      Authorization: `Basic ${key}`,
      'Content-Length': String(Buffer.byteLength(body)),
    },
    body,
  })

  if (response.status < 200 || response.status >= 300) {
    throw new AiError(
      'PROVIDER_ERROR',
      'Не удалось получить токен GigaChat. Проверьте ключ авторизации и сертификат НУЦ Минцифры.',
      { status: response.status, detail: response.body.slice(0, 500) },
    )
  }

  let parsed: { access_token?: string; expires_at?: number }
  try {
    parsed = JSON.parse(response.body) as { access_token?: string; expires_at?: number }
  } catch {
    throw new AiError('PROVIDER_ERROR', 'GigaChat вернул нечитаемый ответ при выдаче токена.')
  }
  if (!parsed.access_token) {
    throw new AiError('PROVIDER_ERROR', 'GigaChat вернул ответ без токена доступа.')
  }
  // expires_at приходит в миллисекундах Unix (иногда в секундах).
  const expiresAt = typeof parsed.expires_at === 'number'
    ? (parsed.expires_at < 10_000_000_000 ? parsed.expires_at * 1000 : parsed.expires_at)
    : Date.now() + 25 * 60_000
  tokenCache = { accessToken: parsed.access_token, expiresAt }
  return parsed.access_token
}

export const gigachatAdapter: AiProviderAdapter = {
  kind: 'gigachat',
  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const token = await accessToken()
    const model = input.model || AI_BUILTIN_MODEL_NAME
    const payload = JSON.stringify({
      model,
      messages: input.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      temperature: input.temperature ?? 0.3,
      max_tokens: input.maxTokens ?? 1024,
    })

    const response = await gigachatHttpsJson(CHAT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'Content-Length': String(Buffer.byteLength(payload)),
      },
      body: payload,
    })

    if (response.status < 200 || response.status >= 300) {
      throw new AiError(
        'PROVIDER_ERROR',
        'GigaChat не ответил на запрос. Попробуйте позже или подключите свою модель.',
        { status: response.status, detail: response.body.slice(0, 500) },
      )
    }

    let body: {
      choices?: Array<{ message?: { content?: string } }>
      usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number }
      model?: string
    }
    try {
      body = JSON.parse(response.body) as typeof body
    } catch {
      throw new AiError('PROVIDER_ERROR', 'GigaChat вернул нечитаемый ответ.')
    }

    const content = body.choices?.[0]?.message?.content?.trim()
    if (!content) {
      throw new AiError('PROVIDER_ERROR', 'GigaChat вернул пустой ответ.')
    }
    const promptTokens = body.usage?.prompt_tokens ?? 0
    const completionTokens = body.usage?.completion_tokens ?? 0
    const totalTokens = body.usage?.total_tokens ?? promptTokens + completionTokens
    return {
      content,
      model: body.model ?? model,
      usage: { promptTokens, completionTokens, totalTokens },
    }
  },
}
