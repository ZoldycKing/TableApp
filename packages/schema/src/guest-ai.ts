import { z } from 'zod'
import { builderAiProposalSchema } from './builder-ai'

/** Расширения, которые принимает гостевой черновик. Старый .xls отсекается импортом. */
export const GUEST_AI_FILE_EXTENSIONS = ['.csv', '.tsv', '.xls', '.xlsx'] as const

/** Лимит файла — как у обычного импорта (15 МБ). */
export const GUEST_AI_MAX_FILE_BYTES = 15 * 1024 * 1024

/** Текст запроса с лендинга. */
export const GUEST_AI_MAX_TEXT = 4000

/** Черновик живёт сутки. */
export const GUEST_AI_DRAFT_TTL_MS = 24 * 60 * 60 * 1000

/**
 * Глобальный суточный лимит гостевых ответов ИИ (все IP вместе).
 * Переопределяется env `GUEST_AI_DAILY_LIMIT`.
 */
export const GUEST_AI_DEFAULT_DAILY_LIMIT = 200

/** Сколько черновиков с одного IP за час. */
export const GUEST_AI_IP_HOURLY_LIMIT = 8

export const guestAiSheetPreviewSchema = z.object({
  sheetName: z.string().max(200),
  columns: z.array(z.string().max(120)).max(80),
  sampleRows: z.array(z.array(z.string().max(200)).max(80)).max(5),
  rowCount: z.number().int().nonnegative(),
}).strict()

export type GuestAiSheetPreview = z.infer<typeof guestAiSheetPreviewSchema>

export const guestAiReplySchema = z.object({
  message: z.string().min(1).max(8000),
  proposal: builderAiProposalSchema.nullable(),
}).strict()

export type GuestAiReply = z.infer<typeof guestAiReplySchema>

export const guestAiDraftPublicSchema = z.object({
  draftId: z.string().min(1).max(80),
  claimToken: z.string().min(1).max(200),
  expiresAt: z.string().datetime(),
  reply: guestAiReplySchema,
  hasFile: z.boolean(),
  loginPath: z.string().min(1).max(500),
}).strict()

export type GuestAiDraftPublic = z.infer<typeof guestAiDraftPublicSchema>
