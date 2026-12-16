import { afterEach, describe, expect, it, vi } from 'vitest'
import { AiError } from '../errors'
import { openaiCompatibleAdapter } from './openai-compatible'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('OpenAI-совместимый адаптер', () => {
  it('зовёт /v1/chat/completions и разбирает ответ', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({
        model: 'gpt-4o-mini',
        choices: [{ message: { content: '  работает  ' } }],
        usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
      }), { status: 200 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await openaiCompatibleAdapter.chat({
      messages: [{ role: 'user', content: 'ping' }],
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com',
      apiKey: 'sk-test-key',
    })

    expect(result.content).toBe('работает')
    expect(result.usage.totalTokens).toBe(4)
    expect(fetchMock).toHaveBeenCalledOnce()
    const call = fetchMock.mock.calls.at(0) as [string, RequestInit] | undefined
    expect(call?.[0]).toBe('https://api.openai.com/v1/chat/completions')
    expect(call?.[1].headers).toMatchObject({ Authorization: 'Bearer sk-test-key' })
  })

  it('без base URL отказывает понятно', async () => {
    await expect(openaiCompatibleAdapter.chat({
      messages: [{ role: 'user', content: 'ping' }],
      model: 'x',
      apiKey: 'sk-test-key',
    })).rejects.toBeInstanceOf(AiError)
  })

  it('ошибку провайдера оборачивает', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 401 })))
    await expect(openaiCompatibleAdapter.chat({
      messages: [{ role: 'user', content: 'ping' }],
      model: 'x',
      baseUrl: 'https://api.deepseek.com',
      apiKey: 'bad',
    })).rejects.toMatchObject({ code: 'PROVIDER_ERROR' })
  })
})
