import type { ReactNode } from 'react'
import css from './ui.module.css'

/**
 * Shared empty state for platform and cabinet lists.
 * One title, optional hint, optional single action — no decorative card chrome.
 */
export function EmptyState({
  title,
  hint,
  action,
  icon,
}: {
  title: string
  hint?: string
  action?: ReactNode
  icon?: ReactNode
}) {
  return (
    <div className={css.empty} role="status">
      {icon ? <div className={css.emptyIcon} aria-hidden>{icon}</div> : null}
      <p className={css.emptyTitle}>{title}</p>
      {hint ? <p className={css.emptyHint}>{hint}</p> : null}
      {action ? <div className={css.emptyAction}>{action}</div> : null}
    </div>
  )
}
