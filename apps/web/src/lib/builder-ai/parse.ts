import { builderAiReplySchema, type BuilderAiReply } from '@tableapp/schema'

/** Достаёт JSON ответа модели из текста (ограждение ```json или сырой объект). */
export function parseBuilderAiReply(raw: string): BuilderAiReply | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidates = [fenced?.[1]?.trim(), trimmed].filter((value): value is string => Boolean(value))

  for (const candidate of candidates) {
    const start = candidate.indexOf('{')
    const end = candidate.lastIndexOf('}')
    if (start < 0 || end <= start) continue
    try {
      const parsed = JSON.parse(candidate.slice(start, end + 1))
      const result = builderAiReplySchema.safeParse(parsed)
      if (result.success) return result.data
    } catch {
      /* следующий кандидат */
    }
  }
  return null
}
