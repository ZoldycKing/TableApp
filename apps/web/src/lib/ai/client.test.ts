import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./settings', () => ({
  loadAiSettings: vi.fn(),
  decryptProviderKey: vi.fn(),
}))

vi.mock('./usage', () => ({
  reserveAiRequest: vi.fn(async () => ({ periodKey: '2026-03', planId: 'free' })),
  commitAiTokens: vi.fn(async () => undefined),
  releaseAiRequest: vi.fn(async () => undefined),
}))

vi.mock('./providers/gigachat', () => ({
  gigachatConfigured: vi.fn(() => false),
  gigachatAdapter: {
    kind: 'gigachat',
    chat: vi.fn(),
  },
}))

vi.mock('./providers/mock', async () => {
  const actual = await vi.importActual<typeof import('./providers/mock')>('./providers/mock')
  return {
    ...actual,
    mockAllowed: vi.fn(() => true),
  }
})

import { completeChat } from './client'
import { loadAiSettings, decryptProviderKey } from './settings'
import { reserveAiRequest, commitAiTokens } from './usage'
import { openaiCompatibleAdapter } from './providers/openai-compatible'

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

const usage = {
  requestsUsed: 0,
  requestsLimit: 50,
  tokensUsed: 0,
  tokensLimit: 100_000,
  resetsAt: '2026-03-31T21:00:00.000Z',
  periodKey: '2026-03',
}

describe('completeChat', () => {
  it('на встроенной модели резервирует лимит и зовёт mock', async () => {
    vi.mocked(loadAiSettings).mockResolvedValue({
      source: 'builtin',
      activeProviderId: null,
      builtin: { available: true, reason: null, modelName: 'mock' },
      usage,
      builtinLimitApplies: true,
      providers: [],
      secretsReady: true,
      secretsHint: null,
    })

    const result = await completeChat('wsp_1', {
      messages: [{ role: 'user', content: 'привет' }],
    })

    expect(reserveAiRequest).toHaveBeenCalledWith('wsp_1', expect.any(Number))
    expect(commitAiTokens).toHaveBeenCalled()
    expect(result.transport).toBe('mock')
    expect(result.billedBuiltin).toBe(true)
    expect(result.content).toMatch(/тестового режима/i)
  })

  it('на своей модели лимит не трогает', async () => {
    vi.mocked(loadAiSettings).mockResolvedValue({
      source: 'custom',
      activeProviderId: 'aip_1',
      builtin: { available: true, reason: null, modelName: 'GigaChat' },
      usage,
      builtinLimitApplies: false,
      providers: [],
      secretsReady: true,
      secretsHint: null,
    })
    vi.mocked(decryptProviderKey).mockResolvedValue({
      kind: 'openai_compatible',
      model: 'gpt-4o-mini',
      baseUrl: 'https://api.openai.com',
      apiKey: 'sk-test',
      label: 'OpenAI',
    })
    vi.spyOn(openaiCompatibleAdapter, 'chat').mockResolvedValue({
      content: 'ок',
      model: 'gpt-4o-mini',
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    })

    const result = await completeChat('wsp_1', {
      messages: [{ role: 'user', content: 'ping' }],
    })

    expect(reserveAiRequest).not.toHaveBeenCalled()
    expect(result.billedBuiltin).toBe(false)
    expect(result.content).toBe('ок')
  })
})
