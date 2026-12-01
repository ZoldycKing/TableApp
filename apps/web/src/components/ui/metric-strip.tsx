import Link from 'next/link'
import type { ReactNode } from 'react'
import css from './ui.module.css'

export type MetricStripItem = {
  key: string
  label: string
  value: ReactNode
  href?: string
  bad?: boolean
}

/**
 * Hairline KPI strip for cabinet dashboards (`/app`, «Сегодня»).
 * Equal columns, `--sc-border` dividers, 16px vertical padding, 20–24px
 * horizontal inset beside each vertical rule — not a card row.
 */
export function MetricStrip({
  items,
  label = 'Показатели',
  className,
}: {
  items: readonly MetricStripItem[]
  label?: string
  className?: string
}) {
  const columns = Math.max(1, items.length)
  return (
    <div
      className={[css.metricStrip, className].filter(Boolean).join(' ')}
      role="group"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {items.map(item => {
        const body = (
          <>
            <small>{item.label}</small>
            <b data-bad={item.bad || undefined}>{item.value}</b>
          </>
        )
        if (item.href) {
          return (
            <Link key={item.key} href={item.href} className={css.metricCell}>
              {body}
            </Link>
          )
        }
        return (
          <div key={item.key} className={css.metricCell}>
            {body}
          </div>
        )
      })}
    </div>
  )
}
