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
  align = 'start',
}: {
  title: string
  hint?: string
  action?: ReactNode
  icon?: ReactNode
  /** `center` for modal/dialog empty bodies; lists stay start-aligned. */
  align?: 'start' | 'center'
}) {
  return (
    <div className={css.empty} data-align={align === 'center' ? 'center' : undefined} role="status">
      {icon ? <div className={css.emptyIcon} aria-hidden>{icon}</div> : null}
      <p className={css.emptyTitle}>{title}</p>
      {hint ? <p className={css.emptyHint}>{hint}</p> : null}
      {action ? <div className={css.emptyAction}>{action}</div> : null}
    </div>
  )
}
