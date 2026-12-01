import { apps, db } from '@tableapp/db'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { desc, eq, getTableColumns, sql } from 'drizzle-orm'
import { AppsManager, type AppCardItem } from '@/components/apps-manager'
import { AppsCompanyTip } from '@/components/apps-company-tip'
import { AppChrome } from '@/components/app-chrome'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'
import { loadBusinessProfile } from '@/lib/business-profile'
import { restrictedTables } from '@/lib/table-permissions'
import { Button } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

/*
 * В поиске этой странице делать нечего: за ней рабочее пространство.
 * Запрет в robots.txt обход закрывает, но не индексацию — адрес, на который
 * кто-то сослался, попадает в выдачу и без обхода. Отказ говорится здесь.
 */
export const metadata = { ...PRIVATE_PAGE, title: 'Приложения' }

export const dynamic = 'force-dynamic'

export default async function AppsPage() {
  const member = await requireMember()
  const rows = await db
    .select({
      ...getTableColumns(apps),
      hasUnpublishedChanges: sql<boolean>`${apps.draft} is distinct from ${apps.published}`,
    })
    .from(apps)
    .where(eq(apps.workspaceId, member.workspaceId))
    .orderBy(desc(apps.updatedAt))

  const cards: AppCardItem[] = rows.flatMap((row) => {
    const read = readAppDefinition(row.draft)
    if (!read.ok) return []
    const screens = Array.isArray(read.app.screens) ? read.app.screens.length : 0
    return [{
      id: row.id,
      name: row.name,
      screens,
      updatedAt: row.updatedAt.toISOString(),
      published: Boolean(row.published),
      hasUnpublishedChanges: Boolean(row.published) && row.hasUnpublishedChanges,
    }]
  })

  const chrome = {
    member: { email: member.email, workspaceName: member.workspaceName, role: member.role },
    memberships: await listMemberships(member.userId),
    activeWorkspaceId: member.workspaceId,
  }
  const canCreate = member.role !== 'viewer' && !restrictedTables(member)
  const canEdit = member.role !== 'viewer'
  const profile = await loadBusinessProfile(member.workspaceId)

  return (
    <AppChrome {...chrome}>
      <main className={css.root}>
        <header className={css.top}>
          <div className={css.copy}>
            <h1 className={css.title}>Приложения</h1>
            <p className={css.sub}>Приложения для ваших клиентов и команды.</p>
          </div>
          {canCreate && cards.length > 0 ? (
            <div className={css.acts}>
              <Button href="/apps/new" size="sm">Создать приложение</Button>
            </div>
          ) : null}
        </header>

        <AppsCompanyTip profile={profile} canEdit={canEdit} />

        <AppsManager apps={cards} canEdit={canEdit} canCreate={canCreate} />
      </main>
    </AppChrome>
  )
}
