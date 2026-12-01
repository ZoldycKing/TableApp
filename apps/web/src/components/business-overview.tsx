import Link from 'next/link'
import type { BusinessOverviewData } from '@/lib/business-overview-data'
import { overviewNextAction, overviewPermissions } from '@/lib/business-overview-data'
import { ROLE_LABELS } from '@/lib/roles'
import { tableWorkLink } from '@/lib/table-work-link'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { ShellIcon } from './shell/icons'
import { FirstEntry } from './first-entry'
import css from './business-overview.module.css'

function updatedDate(value: string) {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(value))
}

function appStatus(app: BusinessOverviewData['apps'][number]) {
  if (!app.published) return <Badge tone="wait">Черновик</Badge>
  if (app.hasUnpublishedChanges) return <Badge tone="info">Есть изменения</Badge>
  return <Badge tone="ok">Опубликовано</Badge>
}

export function BusinessOverview({ data }: { data: BusinessOverviewData }) {
  const next = overviewNextAction(data)
  const permissions = overviewPermissions(data.role)
  if (permissions.edit && data.tables.length === 0 && data.apps.length === 0) return <FirstEntry />

  const published = data.apps.filter(app => app.published).length
  const pending = data.apps.filter(app => !app.published || app.hasUnpublishedChanges).length
  const rowTotal = data.tables.reduce((sum, table) => sum + table.rowCount, 0)
  const metrics = [
    { label: 'Таблицы', value: data.tables.length, href: '/tables' },
    { label: 'Записи', value: rowTotal, href: '/tables' },
    { label: 'Приложения', value: data.apps.length, href: '/apps' },
  ] as const

  return (
    <main className={css.root}>
      <header className={css.top}>
        <div className={css.copy}>
          <div className={css.titleRow}>
            <h1 className={css.title}>Обзор пространства</h1>
            <Badge tone="neutral">{ROLE_LABELS[data.role]}</Badge>
          </div>
          <p className={css.sub}>Таблицы и приложения — что делать дальше.</p>
        </div>
        <div className={css.acts}>
          {permissions.edit ? (
            <Button href="/setup" variant="secondary" size="sm">Подготовить приложение</Button>
          ) : null}
        </div>
      </header>

      <section className={css.next} aria-labelledby="business-next-action">
        <div className={css.nextCopy}>
          <h2 id="business-next-action" className={css.nextTitle}>{next.title}</h2>
          <p className={css.nextHint}>{next.description}</p>
        </div>
        <Button href={next.href} variant="brand" size="sm">{next.label}</Button>
      </section>

      <div className={css.mk} role="group" aria-label="Показатели пространства">
        {metrics.map(metric => (
          <Link key={metric.label} href={metric.href}>
            <small>{metric.label}</small>
            <b>{metric.value.toLocaleString('ru-RU')}</b>
          </Link>
        ))}
      </div>

      <div className={css.grid}>
        <section aria-labelledby="overview-tables">
          <div className={css.sec}>
            <h2 id="overview-tables">Недавние таблицы</h2>
            <Link href="/tables">Все таблицы</Link>
          </div>
          {data.tables.length ? (
            <ul className={css.list}>
              {data.tables.slice(0, 4).map(table => (
                <li key={table.id}>
                  <Link href={tableWorkLink(table.id, permissions.edit)} className={css.row}>
                    <span className={css.rowBody}>
                      <span className={css.rowTitle}>{table.name}</span>
                      <span className={css.rowMeta}>
                        Записей: {table.rowCount.toLocaleString('ru-RU')} · Изменена {updatedDate(table.updatedAt)}
                      </span>
                    </span>
                    <span className={css.chevron} aria-hidden>→</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Таблиц пока нет"
              hint={permissions.edit
                ? 'Загрузите данные из файла или добавьте вручную.'
                : 'Таблицы появятся, когда владелец или редактор добавит данные.'}
              action={permissions.edit ? <Button href="/import" variant="secondary" size="sm">Загрузить Excel или CSV</Button> : undefined}
            />
          )}
          {permissions.edit && data.tables.length ? (
            <div className={css.rowActs}>
              <Button href="/import" variant="secondary" size="sm">
                <ShellIcon name="table" className="size-4" />
                Загрузить таблицу
              </Button>
              <Button href="/templates" variant="secondary" size="sm">
                <ShellIcon name="template" className="size-4" />
                Выбрать шаблон
              </Button>
            </div>
          ) : null}
        </section>

        <section aria-labelledby="overview-apps">
          <div className={css.sec}>
            <h2 id="overview-apps">Приложения пространства</h2>
            <Link href="/apps">Все приложения</Link>
          </div>
          {data.apps.length ? (
            <>
              <p className={css.rowMeta} style={{ marginBottom: 8 }}>
                Опубликовано: {published}{pending ? ` · Требуют проверки: ${pending}` : ''}
              </p>
              <ul className={css.list}>
                {data.apps.slice(0, 3).map(app => (
                  <li key={app.id} className={css.row} style={{ alignItems: 'flex-start' }}>
                    <span className={css.rowBody}>
                      <span className={css.rowTitle} style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                        {app.name}
                        {appStatus(app)}
                      </span>
                      <span className={css.rowMeta}>
                        {!app.published
                          ? 'Доступно в кабинете. Рабочая ссылка появится после публикации.'
                          : app.hasUnpublishedChanges
                            ? 'Пользователи видят предыдущую опубликованную версию.'
                            : 'Рабочая ссылка доступна пользователям с настроенными правами.'}
                      </span>
                      <span className={css.rowActs}>
                        <Button href={`/apps/${encodeURIComponent(app.id)}`} variant="secondary" size="sm">
                          {permissions.edit ? 'Настроить' : 'Посмотреть'}
                        </Button>
                        {app.published ? (
                          <Button href={`/a/${encodeURIComponent(app.slug)}`} variant="ghost" size="sm">
                            Открыть
                          </Button>
                        ) : null}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              title="Приложений пока нет"
              hint={permissions.edit
                ? 'Соберите приложение из таблиц для себя, команды или клиентов.'
                : 'Когда приложение будет подготовлено, здесь появятся настройки и ссылка.'}
              action={permissions.edit ? (
                <Button
                  href={data.tables.length ? `/tables/${encodeURIComponent(data.tables[0]!.id)}` : '/setup'}
                  variant="secondary"
                  size="sm"
                >
                  {data.tables.length ? 'Выбрать таблицу' : 'Начать настройку'}
                </Button>
              ) : undefined}
            />
          )}
        </section>
      </div>

      <nav className={css.foot} aria-label="Другие разделы пространства">
        <Link href="/messages">Сообщения клиентов</Link>
        {permissions.manageTeam ? <Link href="/team">Команда и доступ</Link> : null}
        <Link href="/usage">Тариф и лимиты</Link>
      </nav>
    </main>
  )
}
