import Link from 'next/link'
import { OwnerHelpButton } from '@/components/owner-help'
import { apps, db } from '@tableapp/db'
import { appSchema } from '@tableapp/schema'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { and, eq } from 'drizzle-orm'
import { notFound, redirect } from 'next/navigation'
import { AppChrome } from '@/components/app-chrome'
import { BusinessSettings } from '@/components/business-settings'
import { FirstEntry } from '@/components/first-entry'
import { OwnerBookingSetup } from '@/components/owner-booking-setup'
import { AppEditor } from '@/components/builder/app-editor'
import { SetupTableList } from '@/components/setup-table-list'
import { TemplateIcon } from '@/components/template-icon'
import { PublicationStatus } from '@/components/publication-status'
import { PrepareApp } from '@/components/prepare-app'
import { TemplatePreparation } from '@/components/template-preparation'
import { ShellIcon } from '@/components/shell/icons'
import { templatePreparation } from '@/lib/template-preparation'
import { loadBusinessOverview, overviewPermissions } from '@/lib/business-overview-data'
import { loadTableDirectory } from '@/lib/table-directory-data'
import { loadWorkspaceRuntime } from '@/lib/app-runtime'
import { guidedSetupPlan, setupHelpHref, setupHref, setupStep, setupTableHref, tablePurpose } from '@/lib/guided-setup'
import { listMemberships, requireWorkspaceMember as requireMember } from '@/lib/session'
import { PRIVATE_PAGE } from '@/lib/seo'
import { Button, PageHeader } from '@/components/ui'
import css from '@/components/apps-workspace.module.css'

export const metadata = { title: 'Подготовка приложения', ...PRIVATE_PAGE }
export const dynamic = 'force-dynamic'

export default async function BusinessSetupPage({
  searchParams,
}: {
  searchParams: Promise<{ app?: string; step?: string; panel?: string }>
}) {
  const member = await requireMember()
  const [data, memberships, query] = await Promise.all([
    loadBusinessOverview(),
    listMemberships(member.userId),
    searchParams,
  ])
  if (!data) redirect('/login')
  const chrome = {
    member: { email: member.email, workspaceName: member.workspaceName, role: member.role },
    memberships,
    activeWorkspaceId: member.workspaceId,
  }
  const canEdit = overviewPermissions(data.role).edit
  if (!data.tables.length && !data.apps.length && canEdit) {
    return (
      <AppChrome {...chrome}>
        <FirstEntry />
      </AppChrome>
    )
  }

  const selected = query.app
    ? data.apps.find(app => app.id === query.app)
    : data.apps.find(app => !app.published) ?? data.apps[0]
  if (query.app && !selected) notFound()

  const [record] = selected
    ? await db.select().from(apps).where(and(eq(apps.id, selected.id), eq(apps.workspaceId, member.workspaceId))).limit(1)
    : []
  const definition = record ? readAppDefinition(record.draft) : null
  if (definition?.ok && definition.formatVersion === 2) redirect(`/apps/${encodeURIComponent(record!.id)}`)

  const parsed = record ? appSchema.safeParse({ ...(record.draft as object), slug: record.slug }) : null
  if (record && !parsed?.success) notFound()
  const app = parsed?.success ? parsed.data : null
  if (app?.purpose === 'personal') redirect(`/apps/${encodeURIComponent(app.id)}`)

  const directory = await loadTableDirectory(member.workspaceId)
  if (!app && canEdit) {
    return (
      <AppChrome {...chrome}>
        <main className={css.root}>
          <PageHeader
            title="Приложение из ваших таблиц"
            subtitle="Данные уже загружены. Теперь подготовьте приложение для работы с ними."
          />
          <PrepareApp tables={directory.map(table => ({ id: table.id, name: table.name }))} />
        </main>
      </AppChrome>
    )
  }

  const relevant = app
    ? directory.filter(table => table.apps.some(link => link.id === app.id && link.inDraft))
    : directory
  const stepId = setupStep(query.step ?? (data.profile ? 'data' : 'business'))
  const plan = guidedSetupPlan(app, relevant.flatMap(table => table.relations))
  const index = plan.steps.findIndex(step => step.id === stepId)
  const step = plan.steps[index]!
  const total = plan.steps.length
  const progress = ((index + 1) / total) * 100
  const runtime = app && (stepId === 'review' || (stepId === 'work' && Boolean(app.booking)))
    ? await loadWorkspaceRuntime(member.workspaceId, { metadataOnly: stepId === 'review', app })
    : null
  const taskTables = relevant.map(table => ({
    ...table,
    description: plan.tasks.find(task => task.id === table.id)?.description ?? tablePurpose(app, table.id),
    stage: plan.tasks.find(task => task.id === table.id)?.stage,
  }))
  const dataTables = taskTables.filter(table => table.stage === 'data' || !plan.tasks.length)
  const workTables = taskTables.filter(table => table.stage === 'work')
  const laterTables = taskTables.filter(table => table.stage === 'activity' || (!table.stage && plan.tasks.length))
  const sampleData = app && stepId === 'data' ? await templatePreparation(member.workspaceId, app.id) : null
  const help = setupHelpHref(
    stepId === 'data'
      ? 'tables'
      : stepId === 'work'
        ? plan.workHelp
        : stepId === 'review'
          ? 'publish'
          : 'company',
    app?.id,
    stepId,
  )

  const backHref = index > 0 ? setupHref(app?.id, plan.steps[index - 1]!.id) : '/app'
  const backLabel = index > 0 ? 'Назад' : 'К приложению'
  const nextHref = index < total - 1
    ? setupHref(app?.id, plan.steps[index + 1]!.id)
    : app
      ? `/apps/${encodeURIComponent(app.id)}`
      : '/app'
  const nextLabel =
    stepId === 'business' ? 'Продолжить'
    : stepId === 'data' ? 'Продолжить'
    : stepId === 'work' ? 'Проверить приложение'
    : 'К приложению'

  const reviewEditor = stepId === 'review' && Boolean(runtime)
  const columnClass = reviewEditor ? css.setupWide : css.setupColumn

  return (
    <AppChrome {...chrome} wide={reviewEditor}>
      <main className={`${css.root} ${columnClass}`}>
        <PageHeader
          title="Настройка приложения"
          subtitle={(
            <span className={css.setupHeaderMeta}>
              {plan.icon ? <TemplateIcon id={plan.icon} className={css.setupHeaderIcon} /> : null}
              <span className={css.setupHeaderCopy}>
                <span>{app?.name ?? data.businessName}</span>
                {selected ? (
                  <PublicationStatus
                    published={selected.published}
                    hasChanges={selected.hasUnpublishedChanges}
                  />
                ) : null}
              </span>
            </span>
          )}
          actions={!reviewEditor ? <OwnerHelpButton href={help} className={css.textLinkButton} /> : undefined}
        />

        <nav aria-label="Шаги подготовки" className={css.setupSteps}>
          <div className={css.setupStepsMobile}>
            <p className={css.setupStepsMobileLabel}>
              Шаг {index + 1} из {total}
              <span aria-hidden> · </span>
              {step.name}
            </p>
            <div
              className={css.setupProgress}
              role="progressbar"
              aria-valuemin={1}
              aria-valuenow={index + 1}
              aria-valuemax={total}
              aria-label={`Шаг ${index + 1} из ${total}`}
            >
              <span className={css.setupProgressFill} style={{ width: `${progress}%` }} />
            </div>
          </div>

          <ol className={css.setupStepList}>
            {plan.steps.map((item, at) => {
              const done = at < index
              const current = at === index
              return (
                <li key={item.id} className={css.setupStepItem}>
                  {at > 0 ? <span className={css.setupStepLine} data-done={done || current || undefined} aria-hidden /> : null}
                  <Link
                    href={setupHref(app?.id, item.id)}
                    aria-current={current ? 'step' : undefined}
                    className={css.setupStep}
                    data-current={current || undefined}
                    data-done={done || undefined}
                  >
                    <span className={css.setupStepMark} aria-hidden>
                      {done ? <ShellIcon name="check" className="size-3.5" /> : at + 1}
                    </span>
                    <span className={css.setupStepName}>{item.name}</span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </nav>

        {!canEdit ? (
          <p role="status" className={css.hint}>
            У вас доступ только для просмотра. Изменять данные и публиковать приложение может владелец или редактор.
          </p>
        ) : null}

        <section aria-labelledby="setup-task" data-guide="setup-task" className={css.setupTask}>
          <div className={css.setupTaskHead}>
            <h2 id="setup-task" className={reviewEditor ? css.srOnly : css.teamTitle}>
              {step.title}
            </h2>
            {!reviewEditor ? <p className={css.hint}>{step.description}</p> : null}
          </div>

          {stepId === 'business' ? (
            <BusinessSettings
              key={data.workspaceId}
              profile={data.profile}
              canEdit={canEdit}
              nextHref={canEdit ? setupHref(app?.id, 'data') : undefined}
              setup
            />
          ) : null}

          {stepId === 'data' ? (
            <>
              {sampleData && app ? (
                <TemplatePreparation key={app.id} appId={app.id} sampleCount={sampleData.samples} canEdit={canEdit} />
              ) : null}
              {dataTables.length ? (
                <SetupTableList tables={dataTables} appId={app?.id} step="data" canEdit={canEdit} />
              ) : (
                <p className={css.hint}>Здесь ничего заполнять не нужно. Переходите к следующему шагу.</p>
              )}
              {laterTables.length ? (
                <Link href="/tables" className={css.textLink}>Все таблицы</Link>
              ) : null}
            </>
          ) : null}

          {stepId === 'work' ? (
            <div className={css.setupWork}>
              {canEdit && app?.booking && runtime ? (
                <OwnerBookingSetup key={`${member.userId}:${app.id}`} userId={member.userId} app={app} tables={runtime.tables} />
              ) : null}
              {app?.booking && canEdit ? (
                <div className={css.setupLinks}>
                  {workTables.map(table => (
                    <Link
                      key={table.id}
                      href={setupTableHref(table.id, app.id, 'work')}
                      className={css.textLink}
                    >
                      {table.name === 'Мастера' ? 'Все мастера' : table.name}
                    </Link>
                  ))}
                </div>
              ) : workTables.length ? (
                <SetupTableList tables={workTables} appId={app?.id} step="work" canEdit={canEdit} />
              ) : null}
              {app && !app.booking ? (
                <section className={css.setupPanel}>
                  <h3 className={css.teamTitle}>
                    {app.inventory ? 'Владелец и кладовщик' : 'Доступ сотрудников'}
                  </h3>
                  <p className={css.hint}>
                    {app.inventory
                      ? 'Владелец видит весь склад и стоимость запасов. Кладовщик принимает и выдаёт товары, а закупочные цены ему не видны.'
                      : 'Укажите почту сотрудника и выберите его рабочую роль.'}
                  </p>
                  <div className={css.setupActs}>
                    <Button href={setupHref(app.id, 'review', 'access')} variant="secondary" size="sm">
                      {canEdit ? 'Добавить сотрудника' : 'Посмотреть доступ'}
                    </Button>
                  </div>
                  {!app.inventory ? (
                    <Link href="/team" className={css.textLink}>Команда и доступ к таблицам</Link>
                  ) : null}
                </section>
              ) : !app ? (
                <Button href="/tables" variant="secondary" size="sm">Выбрать таблицу для приложения</Button>
              ) : null}
            </div>
          ) : null}

          {stepId === 'review' ? (
            app && runtime ? (
              <AppEditor
                remotePreview
                key={`${app.id}:${query.panel === 'access'}`}
                initialSection={query.panel === 'access' ? 'access' : 'content'}
                previewInstruction={plan.firstTask}
                helpLinks={{
                  content: setupHelpHref('publish', app.id, 'review'),
                  appearance: setupHelpHref('appearance', app.id, 'review'),
                  access: setupHelpHref('access', app.id, 'review'),
                }}
                canEdit={canEdit}
                initialApp={app}
                business={data.profile}
                tables={Object.values(runtime.tables).map(table => ({
                  id: table.id,
                  name: table.name,
                  primaryFieldId: table.primaryFieldId,
                  fields: table.fields,
                }))}
                views={runtime.views}
                runtimeTables={runtime.tables}
                relatedTitles={runtime.relatedTitles}
                publishedAt={record?.publishedAt?.toISOString() ?? null}
              />
            ) : (
              <div className={css.setupNarrow}>
                <p className={css.hint}>
                  Данные сохранены. Выберите таблицы для приложения, затем настройте его разделы.
                </p>
                {relevant[0] ? (
                  <Button href={`/tables/${relevant[0].id}`} size="sm">Выбрать таблицу</Button>
                ) : (
                  <Button href="/templates" size="sm">Выбрать шаблон</Button>
                )}
              </div>
            )
          ) : null}
        </section>

        <footer className={css.setupFoot}>
          <Button href={backHref} variant="secondary" size="sm">
            {backLabel}
          </Button>
          {stepId === 'business' && canEdit ? (
            <Button type="submit" form="setup-business" size="sm">
              {nextLabel}
            </Button>
          ) : (
            <Button href={nextHref} size="sm">
              {nextLabel}
            </Button>
          )}
        </footer>
      </main>
    </AppChrome>
  )
}
