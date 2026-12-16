import type { AiMessage, BuilderAiReply } from '@tableapp/schema'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { completeChat, isAiError } from '@/lib/ai'
import { buildBuilderAiContext, builderAiSystemPrompt } from './context'
import { parseBuilderAiReply } from './parse'
import { planBuilderAiFallback } from './plan'
import { listRecentAssistantContext } from './history'

function friendlyAiError(error: unknown): string {
  if (isAiError(error)) {
    if (error.code === 'LIMIT_REACHED') {
      return error.message || 'Лимит встроенной модели на этот месяц исчерпан. Подключите свою модель в разделе «ИИ-модель» или подождите сброса.'
    }
    if (error.code === 'NOT_CONFIGURED') {
      return 'ИИ пока недоступен. Настройте модель в разделе «ИИ-модель».'
    }
    if (error.code === 'PROVIDER_ERROR') {
      return error.message || 'Модель не ответила. Проверьте подключение в «ИИ-модель» или попробуйте позже.'
    }
    return error.message
  }
  return 'Не удалось получить ответ. Попробуйте ещё раз.'
}

export async function runBuilderAiTurn(input: {
  workspaceId: string
  appId: string
  app: AppV2
  tables: readonly BuilderV2Table[]
  userText: string
}): Promise<{ ok: true; reply: BuilderAiReply } | { ok: false; error: string }> {
  const context = buildBuilderAiContext(input.app, input.tables)
  const history = await listRecentAssistantContext(input.workspaceId, input.appId, 10)
  const messages: AiMessage[] = [
    { role: 'system', content: builderAiSystemPrompt(context) },
    ...history.map(item => ({ role: item.role, content: item.content })),
    { role: 'user', content: input.userText.slice(0, 4000) },
  ]

  try {
    const result = await completeChat(input.workspaceId, {
      messages,
      maxTokens: 1200,
      temperature: 0.2,
    })
    const parsed = parseBuilderAiReply(result.content)
    if (parsed) return { ok: true, reply: parsed }
    // Модель ответила текстом — склеиваем с эвристикой
    const fallback = planBuilderAiFallback(input.userText, context)
    return {
      ok: true,
      reply: {
        message: result.content.trim().slice(0, 4000) || fallback.message,
        proposal: fallback.proposal,
      },
    }
  } catch (error) {
    // Даже при сбое модели предлагаем понятный план по тексту — конструктор не должен «молчать».
    const fallback = planBuilderAiFallback(input.userText, context)
    if (fallback.proposal) {
      const note = isAiError(error)
        ? `${friendlyAiError(error)} Пока собрал вариант по вашему запросу.`
        : fallback.message
      return { ok: true, reply: { message: note.slice(0, 4000), proposal: fallback.proposal } }
    }
    return { ok: false, error: friendlyAiError(error) }
  }
}

export { planBuilderAiFallback, parseBuilderAiReply, buildBuilderAiContext }
