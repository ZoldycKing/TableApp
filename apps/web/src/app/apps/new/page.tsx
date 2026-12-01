import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { AppChrome } from '@/components/app-chrome'
import { PrepareApp } from '@/components/prepare-app'
import { loadTableDirectory } from '@/lib/table-directory-data'
import { listMemberships, requireWorkspaceMember } from '@/lib/session'
import { restrictedTables } from '@/lib/table-permissions'
import { PRIVATE_PAGE } from '@/lib/seo'
import { builderV2Enabled } from '@/lib/builder-v2'
import { CreateBuilderV2App } from '@/components/builder/v2/create'
import { NewAppMode } from '@/components/new-app-mode'
import { Button } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export const metadata = { ...PRIVATE_PAGE, title: 'Создать приложение' }

export default async function NewAppPage({ searchParams }: { searchParams: Promise<{ table?: string; builder?: string }> }) {
  const member = await requireWorkspaceMember()
  if (member.role === 'viewer' || restrictedTables(member)) redirect('/apps')
  const [query, tables, memberships] = await Promise.all([
    searchParams, loadTableDirectory(member.workspaceId, member), listMemberships(member.userId),
  ])
  const blank = query.builder === '1' && builderV2Enabled()
  if (query.table && !tables.some(table => table.id === query.table)) notFound()
  return (
    <AppChrome
      member={{ email: member.email, workspaceName: member.workspaceName, role: member.role }}
      memberships={memberships}
      activeWorkspaceId={member.workspaceId}
    >
      <main className={css.root}>
        <div className={css.back}>
          <Link href={query.table ? `/t/${encodeURIComponent(query.table)}` : '/apps'} className={css.backLink}>
            ← Назад
          </Link>
        </div>
        <header className={css.top}>
          <div className={css.copy}>
            <h1 className={css.title}>Создать приложение</h1>
            <p className={css.sub}>Из своих таблиц или с нуля в конструкторе.</p>
          </div>
        </header>
        <div className={css.form}>
          {builderV2Enabled() ? <NewAppMode mode={blank ? 'blank' : 'tables'} /> : null}
          {blank ? (
            <CreateBuilderV2App />
          ) : (
            <PrepareApp
              tables={tables.map(({ id, name, rowCount }) => ({ id, name, rowCount }))}
              initialSelected={query.table ? [query.table] : undefined}
              showTitle={false}
            />
          )}
        </div>
      </main>
    </AppChrome>
  )
}
