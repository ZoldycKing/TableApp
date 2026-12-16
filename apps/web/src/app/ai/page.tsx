import { AppChrome } from '@/components/app-chrome'
import { AiModelSettings } from '@/components/ai-model-settings'
import { loadAiSettings } from '@/lib/ai'
import { canAdminister } from '@/lib/roles'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'

export const metadata = { ...PRIVATE_PAGE, title: 'ИИ-модель' }

export const dynamic = 'force-dynamic'

export default async function AiSettingsPage() {
  const member = await requireMember()
  const allowed = canAdminister(member.role)

  const settings = allowed ? await loadAiSettings(member.workspaceId) : null

  const chrome = {
    member: { email: member.email, workspaceName: member.workspaceName, role: member.role },
    memberships: await listMemberships(member.userId),
    activeWorkspaceId: member.workspaceId,
  }

  return (
    <AppChrome {...chrome}>
      <AiModelSettings initial={settings} denied={!allowed} />
    </AppChrome>
  )
}
