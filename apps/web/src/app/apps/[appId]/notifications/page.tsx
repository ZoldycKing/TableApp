import { apps, db } from '@tableapp/db'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { AppChrome } from '@/components/app-chrome'
import { AppNotificationSettings } from '@/components/app-notification-settings'
import { AppSettingsShell } from '@/components/app-settings-shell'
import { appPaymentsFlagEnabled } from '@/lib/app-payments/config'
import { loadNotificationSettings } from '@/lib/notifications/settings'
import { canAdminister } from '@/lib/roles'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  return { title: 'Уведомления', ...PRIVATE_PAGE }
}

export default async function AppNotificationsPage({ params }: { params: Promise<{ appId: string }> }) {
  const member = await requireMember()
  const { appId } = await params
  const [record] = await db.select({ id: apps.id, name: apps.name, workspaceId: apps.workspaceId })
    .from(apps)
    .where(eq(apps.id, appId))
    .limit(1)
  if (!record || record.workspaceId !== member.workspaceId) notFound()

  const allowed = canAdminister(member.role)
  const settings = allowed
    ? await loadNotificationSettings(appId, member.workspaceId)
    : {
      channels: {
        emailEnabled: false,
        ownerEmail: null,
        telegramEnabled: false,
        telegramConfigured: false,
        telegramHint: null,
        telegramChatId: null,
        secretsReady: false,
      },
      recipes: [],
      deliveries: [],
    }

  const chrome = {
    member: { email: member.email, workspaceName: member.workspaceName, role: member.role },
    memberships: await listMemberships(member.userId),
    activeWorkspaceId: member.workspaceId,
  }

  return (
    <AppChrome {...chrome}>
      <AppSettingsShell
        appId={appId}
        appName={record.name}
        section="notifications"
        showPayments={appPaymentsFlagEnabled()}
      >
        <AppNotificationSettings
          appId={appId}
          initial={settings}
          denied={!allowed}
        />
      </AppSettingsShell>
    </AppChrome>
  )
}
