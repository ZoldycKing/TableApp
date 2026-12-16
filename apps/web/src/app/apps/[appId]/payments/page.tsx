import { apps, db } from '@tableapp/db'
import { eq } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { AppChrome } from '@/components/app-chrome'
import { AppPaymentSettings } from '@/components/app-payment-settings'
import { AppSettingsShell } from '@/components/app-settings-shell'
import { appPaymentsFlagEnabled } from '@/lib/app-payments/config'
import { loadAppPaymentShop } from '@/lib/app-payments/shop'
import { canAdminister } from '@/lib/roles'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ appId: string }> }) {
  const { appId } = await params
  return { title: 'Оплата', ...PRIVATE_PAGE }
}

export default async function AppPaymentsPage({ params }: { params: Promise<{ appId: string }> }) {
  const member = await requireMember()
  const { appId } = await params
  const [record] = await db.select({ id: apps.id, name: apps.name, workspaceId: apps.workspaceId })
    .from(apps)
    .where(eq(apps.id, appId))
    .limit(1)
  if (!record || record.workspaceId !== member.workspaceId) notFound()

  const flagOn = appPaymentsFlagEnabled()
  const allowed = canAdminister(member.role)
  // Прямой заход при выключенном флаге — то же понятное состояние, что и по тарифу.
  const shop = allowed
    ? await loadAppPaymentShop(appId, member.workspaceId)
    : null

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
        section="payments"
        showPayments={flagOn}
      >
        <AppPaymentSettings
          appId={appId}
          appName={record.name}
          initial={shop}
          denied={!allowed}
        />
      </AppSettingsShell>
    </AppChrome>
  )
}
