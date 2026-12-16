import type { AiMessage, AiProviderKind } from '@tableapp/schema'

export type ProviderChatInput = {
  messages: AiMessage[]
  model: string
  maxTokens?: number
  temperature?: number
  /** Для OpenAI-совместимых и кастомных шлюзов. */
  baseUrl?: string | null
  apiKey: string
}

export type ProviderChatResult = {
  content: string
  model: string
  usage: {
    promptTokens: number
    completionTokens: number
    totalTokens: number
  }
}

export type AiTransportKind = AiProviderKind | 'gigachat' | 'mock'

export type AiProviderAdapter = {
  kind: AiTransportKind
  chat(input: ProviderChatInput): Promise<ProviderChatResult>
}
