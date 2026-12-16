import { redirect } from 'next/navigation'
import { claimGuestAiDraft } from '@/lib/guest-ai/claim'
import { currentMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'
import { safeNext } from '@/lib/safe-next'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Продолжение с лендинга', ...PRIVATE_PAGE }

function continuePath(draftId: string, claimToken: string): string {
  return `/guest-ai/continue?draftId=${encodeURIComponent(draftId)}&claimToken=${encodeURIComponent(claimToken)}`
}

export default async function GuestAiContinuePage({
  searchParams,
}: {
  searchParams: Promise<{ draftId?: string; claimToken?: string }>
}) {
  const { draftId, claimToken } = await searchParams
  const id = typeof draftId === 'string' ? draftId.trim() : ''
  const token = typeof claimToken === 'string' ? claimToken.trim() : ''

  if (!id || !token) {
    return (
      <main style={{ padding: 32, fontFamily: 'system-ui', maxWidth: 480 }}>
        <h1>Черновик не найден</h1>
        <p>Откройте ссылку из ответа на лендинге или отправьте запрос снова.</p>
      </main>
    )
  }

  const member = await currentMember()
  if (!member) {
    const next = continuePath(id, token)
    redirect(`/login?next=${encodeURIComponent(next)}`)
  }

  const result = await claimGuestAiDraft({ draftId: id, claimToken: token, member })
  if (!result.ok) {
    return (
      <main style={{ padding: 32, fontFamily: 'system-ui', maxWidth: 520 }}>
        <h1>Не удалось открыть черновик</h1>
        <p>{result.error}</p>
      </main>
    )
  }

  const target = safeNext(`/apps/${result.appId}?ai=1&start=1`)
  redirect(target ?? `/apps/${result.appId}`)
}
