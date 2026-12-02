import { asc, eq } from 'drizzle-orm'
import { db, users, workspaceMembers } from '@tableapp/db'
import type { WorkspacePerson } from './workspace-people'

/** Участники пространства для выбора в поле «участник» / ответственном. */
export async function listWorkspacePeople(workspaceId: string): Promise<WorkspacePerson[]> {
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(workspaceMembers.workspaceId, workspaceId))
    .orderBy(asc(users.name), asc(users.email), asc(users.id))

  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    name: (row.name?.trim() || row.email.split('@')[0] || 'Участник'),
  }))
}
