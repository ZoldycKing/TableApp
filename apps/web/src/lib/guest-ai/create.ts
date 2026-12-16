import { db, guestAiDrafts } from '@tableapp/db'
import {
  GUEST_AI_DRAFT_TTL_MS,
  GUEST_AI_MAX_TEXT,
  guestAiDraftPublicSchema,
  guestAiSheetPreviewSchema,
  newId,
  type GuestAiDraftPublic,
  type GuestAiSheetPreview,
} from '@tableapp/schema'
import { buildGuestSheetPreview, fileToBase64, validateGuestAiFile } from './file'
import { reserveGuestIpDraft } from './limits'
import { runGuestAiReply } from './reply'
import {
  checkGuestAntibot,
  clientIpFromHeaders,
  hashClaimToken,
  hashIp,
  newClaimToken,
} from './security'

function loginPathFor(draftId: string, claimToken: string): string {
  const continuePath = `/guest-ai/continue?draftId=${encodeURIComponent(draftId)}&claimToken=${encodeURIComponent(claimToken)}`
  return `/login?next=${encodeURIComponent(continuePath)}`
}

export async function createGuestAiDraft(input: {
  text: string
  file?: File | null
  honeypot?: string | null
  startedAt?: string | null
  headers: Headers
}): Promise<{ ok: true; draft: GuestAiDraftPublic } | { ok: false; error: string; status?: number }> {
  const antibot = checkGuestAntibot({
    honeypot: input.honeypot,
    startedAt: input.startedAt,
  })
  if (!antibot.ok) return { ok: false, error: antibot.error, status: 400 }

  const text = typeof input.text === 'string' ? input.text.trim() : ''
  if (!text) return { ok: false, error: 'Опишите, какое приложение нужно', status: 400 }
  if (text.length > GUEST_AI_MAX_TEXT) {
    return { ok: false, error: `Текст длиннее ${GUEST_AI_MAX_TEXT} символов`, status: 400 }
  }

  let fileBytes: Uint8Array | null = null
  let fileName: string | null = null
  let fileMime: string | null = null
  let preview: GuestAiSheetPreview | null = null

  if (input.file) {
    const valid = validateGuestAiFile(input.file)
    if (!valid.ok) return { ok: false, error: valid.error, status: 400 }
    fileBytes = new Uint8Array(await input.file.arrayBuffer())
    fileName = input.file.name.slice(0, 200)
    fileMime = (input.file.type || 'application/octet-stream').slice(0, 120)
    const built = await buildGuestSheetPreview(fileBytes, fileName)
    if (!built.ok) return { ok: false, error: built.error, status: 400 }
    preview = built.preview
  }

  const ip = clientIpFromHeaders(input.headers)
  const ipHash = hashIp(ip)
  const reserved = await reserveGuestIpDraft(ipHash)
  if (!reserved.ok) return { ok: false, error: reserved.error, status: 429 }

  const reply = await runGuestAiReply({ text, preview })
  if (!reply.ok) return { ok: false, error: reply.error, status: 503 }

  const draftId = newId('guestAiDraft')
  const claimToken = newClaimToken()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + GUEST_AI_DRAFT_TTL_MS)

  await db.insert(guestAiDrafts).values({
    id: draftId,
    claimTokenHash: hashClaimToken(claimToken),
    text,
    fileName,
    fileMime,
    fileContent: fileBytes ? fileToBase64(fileBytes) : null,
    sheetPreview: preview,
    assistantMessage: reply.reply.message,
    assistantProposal: reply.reply.proposal,
    aiReplied: true,
    createdIpHash: ipHash,
    createdAt: now,
    expiresAt,
  })

  const draft = guestAiDraftPublicSchema.parse({
    draftId,
    claimToken,
    expiresAt: expiresAt.toISOString(),
    reply: reply.reply,
    hasFile: Boolean(fileBytes),
    loginPath: loginPathFor(draftId, claimToken),
  })
  return { ok: true, draft }
}

export function parseStoredPreview(value: unknown): GuestAiSheetPreview | null {
  if (value == null) return null
  const parsed = guestAiSheetPreviewSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}
