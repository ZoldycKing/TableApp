import type { ReactNode } from 'react'
import css from './ui.module.css'

/**
 * Shared cabinet page header: H1 + optional subtitle + optional actions.
 * Same rhythm as /apps — keep crumbs (AppChrome) outside this block.
 */
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className={css.pageHeader}>
      <div className={css.pageHeaderCopy}>
        <h1 className={css.pageHeaderTitle}>{title}</h1>
        {subtitle ? <div className={css.pageHeaderSub}>{subtitle}</div> : null}
      </div>
      {actions ? <div className={css.pageHeaderActs}>{actions}</div> : null}
    </header>
  )
}
