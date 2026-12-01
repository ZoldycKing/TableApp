import Link from 'next/link'
import { AppChrome } from '@/components/app-chrome'
import { OwnerKnowledgeBase } from '@/components/owner-help'
import { currentMember, requireMember, listMemberships } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'
import { setupHref, setupStep } from '@/lib/guided-setup'
import { MarketingShell, PageHero, PrimaryLink, Section } from '@/components/marketing/blocks'
import { ImportGuideContent } from '@/components/marketing/import-guide'
import { Button, PageHeader } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export const metadata = { title: 'База знаний', ...PRIVATE_PAGE }
export const dynamic = 'force-dynamic'

export default async function HelpPage({
  searchParams,
}: {
  searchParams: Promise<{ article?: string; app?: string; step?: string }>
}) {
  const [query, visitor] = await Promise.all([searchParams, currentMember()])
  if (!visitor && query.article === 'import') {
    return (
      <MarketingShell signedIn={false}>
        <PageHero
          title="Перенесите таблицу и продолжайте работу."
          lead="Загрузите копию файла. Дальше ведите учёт в Scatta."
          actions={<PrimaryLink href="/login?next=%2Fimport">Загрузить свою таблицу</PrimaryLink>}
        />
        <Section width="narrow">
          <ImportGuideContent />
          <Link href="/how-it-works" className="text-sm text-accent-700 underline underline-offset-4">
            Как устроена работа в Scatta
          </Link>
        </Section>
      </MarketingShell>
    )
  }

  const member = visitor ?? await requireMember()
  const backHref = query.step ? setupHref(query.app, setupStep(query.step)) : '/app'
  const backLabel = query.step ? 'Назад к подготовке' : 'К обзору пространства'

  return (
    <AppChrome
      member={{ email: member.email, role: member.role, workspaceName: member.workspaceName }}
      memberships={await listMemberships(member.userId)}
      activeWorkspaceId={member.workspaceId}
    >
      <main className={css.root}>
        <PageHeader
          title="Как работать в Scatta"
          subtitle="Короткие инструкции по вашим задачам: от первого запуска до таблиц, прав доступа и публикации."
          actions={<Button href={backHref} variant="secondary" size="sm">{backLabel}</Button>}
        />
        <OwnerKnowledgeBase
          context={query.step ? '/setup' : ''}
          appId={query.app}
          articleId={query.article}
        />
      </main>
    </AppChrome>
  )
}
