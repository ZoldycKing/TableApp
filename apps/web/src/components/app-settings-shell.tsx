import Link from 'next/link'
import type { ReactNode } from 'react'
import css from './app-settings-shell.module.css'

/**
 * Оболочка настроек приложения: путь назад и пункты разделов.
 * «Оплата» скрывается, если глобальный флаг выключен.
 */
export function AppSettingsShell({
  appId,
  appName,
  section,
  showPayments = true,
  children,
}: {
  appId: string
  appName: string
  section: 'payments'
  showPayments?: boolean
  children: ReactNode
}) {
  return (
    <div className={css.root}>
      <nav className={css.trail} aria-label="Путь">
        <Link href={`/apps/${encodeURIComponent(appId)}`} className={css.back}>
          ← К приложению
        </Link>
        <span className={css.sep} aria-hidden>/</span>
        <span className={css.appName}>{appName}</span>
        <span className={css.sep} aria-hidden>/</span>
        <span className={css.here}>Настройки</span>
      </nav>

      {showPayments ? (
        <nav className={css.tabs} aria-label="Разделы настроек">
          <Link
            href={`/apps/${encodeURIComponent(appId)}/payments`}
            className={css.tab}
            aria-current={section === 'payments' ? 'page' : undefined}
          >
            Оплата
          </Link>
        </nav>
      ) : null}

      <div className={css.body}>{children}</div>
    </div>
  )
}
