import Link from 'next/link'
import { Logo } from '@/components/marketing/logo'
import { ProtoIcon } from '@/components/builder/prototype/icons'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { StaffSignOut } from '@/components/staff-sign-out'
import type { AccessibleApp, ClientBusiness } from '@/lib/customer-apps'
import css from './my-home.module.css'

const ROLE_BADGE: Record<NonNullable<AccessibleApp['role']>, string> = {
  owner: 'Владелец',
  staff: 'Сотрудник',
}

export type MyHomeProps = {
  email: string
  /** Working apps (owner/staff). Never mix with client-only businesses. */
  apps: readonly AccessibleApp[]
  /**
   * Client directory: business name + logo/icon + link only.
   * No orders, statuses, messages or counts (PR #41/#42).
   */
  clientBusinesses: readonly ClientBusiness[]
}

function appMeta(app: AccessibleApp) {
  if (app.role) return <Badge tone={app.role === 'owner' ? 'info' : 'neutral'}>{ROLE_BADGE[app.role]}</Badge>
  if (app.name && app.name !== app.businessName) return <span className={css.rowMeta}>{app.name}</span>
  return null
}

function AppsSection({ apps, heading }: { apps: readonly AccessibleApp[]; heading: string }) {
  return (
    <section className={css.sec} aria-labelledby="my-apps-heading">
      <div className={css.secHead}>
        <h2 id="my-apps-heading" className={css.secTitle}>{heading}</h2>
        <p className={css.secHint}>Пространства и приложения, где вы владелец или сотрудник.</p>
      </div>
      {apps.length === 0 ? (
        <EmptyState
          title="Рабочих приложений пока нет"
          hint="Для рабочего доступа попросите руководителя добавить вашу почту."
        />
      ) : (
        <ul className={css.list}>
          {apps.map(app => {
            const meta = appMeta(app)
            return (
              <li key={`${app.businessId}:${app.slug}`}>
                <Link href={`/a/${app.slug}`} className={css.row}>
                  <span className={css.rowBody}>
                    <span className={css.rowTitle}>{app.businessName}</span>
                    {meta ? <span className={css.rowMetaRow}>{meta}</span> : null}
                  </span>
                  <span className={css.chevron} aria-hidden>→</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ClientSection({ businesses }: { businesses: readonly ClientBusiness[] }) {
  return (
    <section className={css.sec} aria-labelledby="client-businesses-heading">
      <div className={css.secHead}>
        <h2 id="client-businesses-heading" className={css.secTitle}>Где вы клиент</h2>
        <p className={css.secHint}>Кабинет каждого бизнеса открывается по его ссылке. Здесь только названия.</p>
      </div>
      {businesses.length === 0 ? (
        <EmptyState
          title="Пока нет бизнесов, где вы клиент"
          hint="Когда появится клиентская активность, бизнес покажется здесь ссылкой."
        />
      ) : (
        <ul className={css.list}>
          {businesses.map(business => (
            <li key={business.businessId}>
              <Link href={`/a/${business.slug}`} className={css.row}>
                <span className={css.mark} aria-hidden>
                  {business.logoUrl ? (
                    <img src={business.logoUrl} alt="" width={40} height={40} />
                  ) : (
                    <ProtoIcon name={business.icon} size={22} />
                  )}
                </span>
                <span className={css.rowBody}>
                  <span className={css.rowTitle}>{business.businessName}</span>
                </span>
                <span className={css.chevron} aria-hidden>→</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Platform account home: owner/staff apps and a separate client directory.
 */
export function MyHome({ email, apps, clientBusinesses }: MyHomeProps) {
  const empty = apps.length === 0 && clientBusinesses.length === 0
  const clientFirst = !empty && apps.length === 0 && clientBusinesses.length > 0

  return (
    <div className={css.page}>
      <div className={css.shell}>
        <Link href="/" className={css.brand} aria-label="Scatta">
          <Logo height={28} />
        </Link>

        <header className={css.top}>
          <div className={css.copy}>
            <h1 className={css.title}>{clientFirst ? 'Где вы бываете' : 'Мой кабинет'}</h1>
            <p className={css.sub}>
              Вход выполнен как <span className={css.email} title={email}>{email}</span>
            </p>
          </div>
          <div className={css.signOut}>
            <StaffSignOut />
          </div>
        </header>

        {empty ? (
          <div className={css.sec}>
            <EmptyState
              title="Здесь пока пусто"
              hint="Рабочие приложения и клиентские кабинеты появятся после приглашения."
              action={<Button href="/login" variant="secondary" size="sm">Сменить аккаунт</Button>}
            />
          </div>
        ) : clientFirst ? (
          <>
            <ClientSection businesses={clientBusinesses} />
            <AppsSection apps={apps} heading="Рабочие приложения" />
          </>
        ) : (
          <>
            <AppsSection apps={apps} heading="Ваши приложения" />
            <ClientSection businesses={clientBusinesses} />
          </>
        )}
      </div>
    </div>
  )
}
