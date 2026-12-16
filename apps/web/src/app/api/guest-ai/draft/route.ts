import { NextResponse } from 'next/server'
import { createGuestAiDraft } from '@/lib/guest-ai/create'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Публичный endpoint гостевого черновика с лендинга.
 *
 * multipart/form-data:
 * - text (string, required)
 * - file (optional: .csv/.tsv/.xls/.xlsx, ≤15 МБ)
 * - company_url (honeypot, must be empty)
 * - startedAt (ISO timestamp формы)
 *
 * Ответ 200: { ok: true, draft: GuestAiDraftPublic }
 * Ошибки: { ok: false, error: string }
 */
export async function POST(request: Request) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ ok: false, error: 'Не удалось прочитать запрос' }, { status: 400 })
  }

  const textRaw = form.get('text')
  const text = typeof textRaw === 'string' ? textRaw : ''
  const fileRaw = form.get('file')
  const file = fileRaw instanceof File && fileRaw.size > 0 ? fileRaw : null
  const honeypotRaw = form.get('company_url') ?? form.get('website') ?? form.get('honeypot')
  const honeypot = typeof honeypotRaw === 'string' ? honeypotRaw : ''
  const startedRaw = form.get('startedAt') ?? form.get('formStartedAt')
  const startedAt = typeof startedRaw === 'string' ? startedRaw : null

  const result = await createGuestAiDraft({
    text,
    file,
    honeypot,
    startedAt,
    headers: request.headers,
  })

  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error },
      { status: result.status ?? 400 },
    )
  }

  return NextResponse.json({ ok: true, draft: result.draft })
}
