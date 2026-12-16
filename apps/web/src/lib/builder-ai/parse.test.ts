import { describe, expect, it } from 'vitest'
import { parseBuilderAiReply } from './parse'

describe('parseBuilderAiReply', () => {
  it('читает JSON из ограждения', () => {
    const reply = parseBuilderAiReply(`Вот:\n\`\`\`json\n{"message":"Привет","proposal":{"kind":"clarify","question":"Для кого?","chips":["Клиенты","Команда"]}}\n\`\`\``)
    expect(reply?.message).toBe('Привет')
    expect(reply?.proposal?.kind).toBe('clarify')
  })

  it('читает сырой объект', () => {
    const reply = parseBuilderAiReply('{"message":"Ок","proposal":null}')
    expect(reply).toEqual({ message: 'Ок', proposal: null })
  })

  it('отклоняет мусор', () => {
    expect(parseBuilderAiReply('просто текст')).toBeNull()
  })
})
