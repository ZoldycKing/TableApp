import type { AiMessage, GuestAiReply, GuestAiSheetPreview } from '@tableapp/schema'
import { AI_BUILTIN_MODEL_NAME } from '@tableapp/schema'
import { AiError, isAiError } from '@/lib/ai'
import { gigachatAdapter, gigachatConfigured } from '@/lib/ai/providers/gigachat'
import { mockAdapter, mockAllowed } from '@/lib/ai/providers/mock'
import { parseBuilderAiReply } from '@/lib/builder-ai/parse'
import { planBuilderAiFallback } from '@/lib/builder-ai/plan'
import { buildBuilderAiContext } from '@/lib/builder-ai/context'
import { newBuilderV2App } from '@/lib/builder-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { releaseGuestDailyReply, reserveGuestDailyReply } from './limits'

function previewAsTable(preview: GuestAiSheetPreview | null): BuilderV2Table[] {
  if (!preview?.columns.length) return []
  const fields = preview.columns.map((name, index) => ({
    id: `fld_guest_${index}`,
    name,
    type: 'text' as const,
  }))
  return [{
    id: 'tbl_guest_preview',
    name: preview.sheetName || 'Таблица',
    primaryFieldId: fields[0]!.id,
    fields,
    views: [],
  }]
}

function systemPrompt(preview: GuestAiSheetPreview | null): string {
  const lines = [
    'Ты — помощник конструктора приложений Scatta.',
    'Гость прислал описание приложения и опционально таблицу с лендинга.',
    'Ответь по-русски: что понял из таблицы/запроса и какие экраны соберёшь.',
    'В конце ответа добавь JSON-блок ```json { "message": "...", "proposal": ... } ``` как в конструкторе.',
    'Если данных мало — задай один уточняющий вопрос (proposal.kind = clarify).',
  ]
  if (preview) {
    lines.push(
      `Таблица «${preview.sheetName}»: ${preview.rowCount} строк, колонки: ${preview.columns.join(', ') || '—'}.`,
      preview.sampleRows.length
        ? `Примеры строк: ${preview.sampleRows.map(row => row.join(' | ')).join(' || ')}`
        : '',
    )
  }
  return lines.filter(Boolean).join('\n')
}

/**
 * Один бесплатный ответ встроенной моделью для гостя (без workspace).
 * Лимит — глобальный суточный `GUEST_AI_DAILY_LIMIT`.
 */
export async function runGuestAiReply(input: {
  text: string
  preview: GuestAiSheetPreview | null
}): Promise<{ ok: true; reply: GuestAiReply } | { ok: false; error: string }> {
  const reserved = await reserveGuestDailyReply()
  if (!reserved.ok) return reserved

  const tables = previewAsTable(input.preview)
  const blank = newBuilderV2App({
    id: 'app_guest_preview',
    workspaceId: 'wsp_guest_preview',
    name: 'Черновик',
    slug: 'guest-preview',
    email: 'guest@example.invalid',
  })
  const context = buildBuilderAiContext(blank, tables)
  const messages: AiMessage[] = [
    { role: 'system', content: systemPrompt(input.preview) },
    { role: 'user', content: input.text.slice(0, 4000) },
  ]

  try {
    if (!gigachatConfigured() && !mockAllowed()) {
      throw new AiError('NOT_CONFIGURED', 'ИИ временно недоступен')
    }
    const adapter = !gigachatConfigured() && mockAllowed() ? mockAdapter : gigachatAdapter
    const result = await adapter.chat({
      messages,
      model: AI_BUILTIN_MODEL_NAME,
      apiKey: '',
      maxTokens: 1200,
      temperature: 0.2,
    })
    const parsed = parseBuilderAiReply(result.content)
    if (parsed) {
      return { ok: true, reply: { message: parsed.message, proposal: parsed.proposal ?? null } }
    }

    const fallback = planBuilderAiFallback(input.text, context)
    return {
      ok: true,
      reply: {
        message: (result.content.trim() || fallback.message).slice(0, 4000),
        proposal: fallback.proposal ?? null,
      },
    }
  } catch (error) {
    await releaseGuestDailyReply(reserved.dayKey)
    const fallback = planBuilderAiFallback(input.text, context)
    if (fallback.proposal) {
      const note = isAiError(error)
        ? `${error.message} Пока собрал вариант по вашему запросу.`
        : fallback.message
      return { ok: true, reply: { message: note.slice(0, 4000), proposal: fallback.proposal } }
    }
    return {
      ok: false,
      error: isAiError(error) ? error.message : 'Не удалось получить ответ ИИ',
    }
  }
}
