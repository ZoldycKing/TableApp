import type { AiProviderAdapter, ProviderChatInput, ProviderChatResult } from './types'

/**
 * Mock-провайдер для разработки и тестов, когда нет GIGACHAT_AUTH_KEY.
 * Отвечает предсказуемо и считает «токены» по длине текста.
 */

export const mockAdapter: AiProviderAdapter = {
  kind: 'mock',
  async chat(input: ProviderChatInput): Promise<ProviderChatResult> {
    const last = [...input.messages].reverse().find((m) => m.role === 'user')
    const prompt = last?.content?.trim() || 'привет'
    const content =
      `Это ответ тестового режима Scatta на запрос «${prompt.slice(0, 120)}». ` +
      'Подключите встроенную модель или свою, чтобы получать настоящие ответы.'
    const promptTokens = Math.max(1, Math.ceil(input.messages.reduce((sum, m) => sum + m.content.length, 0) / 4))
    const completionTokens = Math.max(1, Math.ceil(content.length / 4))
    return {
      content,
      model: input.model || 'mock-scatta',
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: promptTokens + completionTokens,
      },
    }
  },
}

export function mockAllowed(): boolean {
  const env = process.env.NODE_ENV
  return env === 'development' || env === 'test' || process.env.AI_ALLOW_MOCK === '1'
}
