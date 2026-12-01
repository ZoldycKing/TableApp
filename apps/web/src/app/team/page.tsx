import { apps, db, users, workspaceMembers, tables } from '@tableapp/db'
import { asc, eq } from 'drizzle-orm'
import { AppChrome } from '@/components/app-chrome'
import { TeamManager, type TeamRow } from '@/components/team-manager'
import { canAdminister, type MemberRole } from '@/lib/roles'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'

/*
 * В поиске этой странице делать нечего: за ней рабочее пространство.
 * Запрет в robots.txt обход закрывает, но не индексацию — адрес, на который
 * кто-то сослался, попадает в выдачу и без обхода. Отказ говорится здесь.
 */
export const metadata = { ...PRIVATE_PAGE, title: 'Команда пространства' }

export const dynamic = 'force-dynamic'

export default async function TeamPage() {
  const member = await requireMember()

  const rows = await db
    .select({
      userId: users.id,
      email: users.email,
      name: users.name,
      role: workspaceMembers.role,
      acceptedAt: workspaceMembers.acceptedAt,
      tableAccess: workspaceMembers.tableAccess,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(workspaceMembers.workspaceId, member.workspaceId))
    .orderBy(asc(workspaceMembers.createdAt))

  const team: TeamRow[] = rows.map((row) => ({
    userId: row.userId,
    email: row.email,
    name: row.name,
    role: row.role as MemberRole,
    accepted: row.acceptedAt !== null,
    isSelf: row.userId === member.userId,
    tableAccess: canAdminister(member.role) ? row.tableAccess : undefined,
  }))

  const applications = await db
    .select({ id: apps.id, name: apps.name })
    .from(apps)
    .where(eq(apps.workspaceId, member.workspaceId))
    .orderBy(asc(apps.createdAt))
  const tableList = canAdminister(member.role)
    ? await db
      .select({ id: tables.id, name: tables.name })
      .from(tables)
      .where(eq(tables.workspaceId, member.workspaceId))
      .orderBy(asc(tables.position))
    : []

  const chrome = {
    member: { email: member.email, workspaceName: member.workspaceName, role: member.role },
    memberships: await listMemberships(member.userId),
    activeWorkspaceId: member.workspaceId,
  }

  return (
    <AppChrome {...chrome}>
      <TeamManager
        rows={team}
        canManage={canAdminister(member.role)}
        tables={tableList}
        workspaceName={member.workspaceName}
        applications={applications}
        appLinkLabel={member.role === 'viewer' ? 'Посмотреть настройки' : 'Настроить экраны и доступ'}
      />
    </AppChrome>
  )
}
