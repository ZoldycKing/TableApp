import type { AiMessage, GuestAiReply, GuestAiSheetPreview } from '@tableapp/schema'
import { AI_BUILTIN_MODEL_NAME } from '@tableapp/schema'
import { AiError, isAiError } from '@/lib/ai'
import { gigachatAdapter, gigachatConfigured } from '@/lib/ai/providers/gigachat'
import { mockAllowed } from '@/lib/ai/providers/mock'
import { parseBuilderAiReply } from '@/lib/builder-ai/parse'
import { buildBuilderAiContext } from '@/lib/builder-ai/context'
import { newBuilderV2App } from '@/lib/builder-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { releaseGuestDailyReply, reserveGuestDailyReply } from './limits'
import { planGuestAiReply } from './plan'

const UNAVAILABLE = 'Встроенная модель временно недоступна'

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
    'Ответь по-русски: что понял из таблицы (число строк, колонки) и какие конкретные экраны/поля соберёшь.',
    'Не предлагай общую «стартовую раскладку» (build_starter): перечисли экран со списком, форму и поля по колонкам.',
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

function isMockBoilerplate(content: string): boolean {
  return /тестового режима Scatta|Подключите встроенную модель/i.test(content)
}

/**
 * Один бесплатный ответ встроенной моделью для гостя (без workspace).
 * Лимит — глобальный суточный `GUEST_AI_DAILY_LIMIT`.
 *
 * В production без GIGACHAT_AUTH_KEY — ошибка «Встроенная модель временно недоступна».
 * В dev/test без ключа — детерминированный план по таблице (не текст mock-адаптера).
 */
export async function runGuestAiReply(input: {
  text: string
  preview: GuestAiSheetPreview | null
}): Promise<{ ok: true; reply: GuestAiReply } | { ok: false; error: string }> {
  const reserved = await reserveGuestDailyReply()
  if (!reserved.ok) return reserved

  const planned = planGuestAiReply({ text: input.text, preview: input.preview })

  if (!gigachatConfigured()) {
    if (!mockAllowed()) {
      await releaseGuestDailyReply(reserved.dayKey)
      return { ok: false, error: UNAVAILABLE }
    }
    return { ok: true, reply: planned }
  }

  const tables = previewAsTable(input.preview)
  const blank = newBuilderV2App({
    id: 'app_guest_preview',
    workspaceId: 'wsp_guest_preview',
    name: 'Черновик',
    slug: 'guest-preview',
    email: 'guest@example.invalid',
  })
  void buildBuilderAiContext(blank, tables)
  const messages: AiMessage[] = [
    { role: 'system', content: systemPrompt(input.preview) },
    { role: 'user', content: input.text.slice(0, 4000) },
  ]

  try {
    const result = await gigachatAdapter.chat({
      messages,
      model: AI_BUILTIN_MODEL_NAME,
      apiKey: '',
      maxTokens: 1200,
      temperature: 0.2,
    })
    if (isMockBoilerplate(result.content)) {
      return { ok: true, reply: planned }
    }
    const parsed = parseBuilderAiReply(result.content)
    if (parsed?.message && !isMockBoilerplate(parsed.message)) {
      const proposal = parsed.proposal ?? planned.proposal
      // Если модель предложила build_starter — заменяем на конкретный план.
      if (proposal?.kind === 'change' && proposal.operations.some(op => op.op === 'build_starter')) {
        return {
          ok: true,
          reply: {
            message: parsed.message.slice(0, 4000),
            proposal: planned.proposal,
          },
        }
      }
      return {
        ok: true,
        reply: {
          message: parsed.message.slice(0, 4000),
          proposal: proposal ?? null,
        },
      }
    }
    return { ok: true, reply: planned }
  } catch (error) {
    await releaseGuestDailyReply(reserved.dayKey)
    if (isAiError(error) && error.code === 'NOT_CONFIGURED') {
      return { ok: false, error: UNAVAILABLE }
    }
    // Сеть/модель: отдаём детерминированный план, чтобы гость всё же получил черновик.
    if (planned.proposal) {
      return { ok: true, reply: planned }
    }
    return {
      ok: false,
      error: isAiError(error) ? error.message : 'Не удалось получить ответ ИИ',
    }
  }
}

export { UNAVAILABLE as GUEST_AI_UNAVAILABLE_MESSAGE }
