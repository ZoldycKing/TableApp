import { describe, expect, it } from 'vitest'
import { builderAiProposalSchema, builderAiReplySchema, BUILDER_AI_EXAMPLE_PROMPTS } from './builder-ai'

describe('builder-ai schema', () => {
  it('принимает clarify и change', () => {
    expect(builderAiProposalSchema.parse({
      kind: 'clarify',
      question: 'Для кого?',
      chips: ['Клиенты'],
    }).kind).toBe('clarify')
    expect(builderAiProposalSchema.parse({
      kind: 'change',
      summary: 'Экран клиентов',
      operations: [{ op: 'add_screen', name: 'Клиенты' }],
    }).kind).toBe('change')
  })

  it('есть примеры промптов без цветочного бизнеса', () => {
    expect(BUILDER_AI_EXAMPLE_PROMPTS.length).toBeGreaterThanOrEqual(3)
    expect(BUILDER_AI_EXAMPLE_PROMPTS.join(' ').toLowerCase()).not.toMatch(/цвет|букет|флорист/)
  })

  it('парсит ответ', () => {
    expect(builderAiReplySchema.parse({ message: 'Готово', proposal: null }).message).toBe('Готово')
  })
})
