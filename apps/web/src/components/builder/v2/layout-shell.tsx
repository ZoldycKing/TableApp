'use client'
import type { CSSProperties, ReactNode } from 'react'
import { ProtoIcon } from '../prototype/icons'
import { ruPrepText } from './ru-prep-text'
import shell from './layout-shell.module.css'

export type ShellMetric = {
  key: string
  value: ReactNode
  caption: string
  icon?: ReactNode
  /** Small context under the value (warehouse, formula, …). */
  note?: ReactNode
  pill?: ReactNode
  tone?: 'rose' | 'amber' | 'mint'
  wide?: boolean
  onClick?: () => void
  active?: boolean
}

export type ShellTab = {
  id: string
  label: string
  count?: number
}

/** One-grid list screen: header control row + single white panel (summary → filters → table). */
export function ListScreenShell({
  title,
  meta,
  actions,
  metrics,
  metricLayout = 'band',
  tabs,
  activeTab,
  onTabChange,
  search,
  selects,
  filterBar,
  children,
  footer,
  hideHeader,
  desktopActions,
  wrapMetrics,
}: {
  title?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
  metrics?: readonly ShellMetric[]
  /** Dashboard cards above the list, or the standard summary band inside it. */
  metricLayout?: 'band' | 'cards'
  tabs?: readonly ShellTab[]
  activeTab?: string
  onTabChange?: (id: string) => void
  search?: ReactNode
  selects?: ReactNode
  /** Shared Glide filter toolbar — replaces legacy tabs/search/selects when set. */
  filterBar?: ReactNode
  children: ReactNode
  footer?: ReactNode
  hideHeader?: boolean
  /** Header actions stay on the desktop row; the phone uses the round add button. */
  desktopActions?: boolean
  /** Builder: wrap the cards metrics row (e.g. selection chrome). */
  wrapMetrics?: (metrics: ReactNode) => ReactNode
}) {
  const visibleMetrics = metrics?.filter(metric => {
    if (metric.value == null || metric.value === '' || metric.value === '—') return false
    return true
  }) ?? []
  const metricCount = visibleMetrics.length
  const cards = metricLayout === 'cards'
  const summary = metricCount ? <div className={shell.summary} data-count={metricCount} data-cards={cards || undefined} style={{ '--shell-metrics': metricCount } as CSSProperties}>
    {visibleMetrics.map(metric => {
      const body = <>
        {cards ? <>
          <p className={shell.metricCaption}>{metric.icon ? <span className={shell.metricIcon} aria-hidden="true">{metric.icon}</span> : null}{metric.caption}</p>
          <p className={shell.metricValue}>{metric.value}</p>
        </> : <>
          <p className={shell.metricValue}>{metric.value}</p>
          <p className={shell.metricCaption}>{metric.caption}</p>
        </>}
        {metric.note ? <p className={shell.metricNote}>{metric.note}</p> : null}
        {metric.pill ? <span className={shell.metricPill} data-tone={metric.tone}>{metric.pill}</span> : null}
      </>
      return metric.onClick
        ? <button
          key={metric.key}
          type="button"
          className={shell.metric}
          data-tile={cards || undefined}
          data-wide={metric.wide || undefined}
          data-clickable=""
          data-active={metric.active || undefined}
          aria-pressed={metric.active}
          onClick={metric.onClick}
        >{body}</button>
        : <div key={metric.key} className={shell.metric} data-tile={cards || undefined} data-wide={metric.wide || undefined}>{body}</div>
    })}
  </div> : null
  const metricsNode = cards && summary ? (wrapMetrics ? wrapMetrics(summary) : summary) : null
  return <div className={shell.shell} data-layout="list">
    {!hideHeader && (title || actions) ? <header className={shell.header}>
      <div className={shell.headerCopy}>
        {title ? <h2 className={shell.headerTitle}>{title}</h2> : null}
        {meta ? <p className={shell.headerMeta}>{meta}</p> : null}
      </div>
      {actions ? <div className={shell.headerActions} data-desktop-only={desktopActions || undefined}>{actions}</div> : null}
    </header> : null}
    {metricsNode}
    <div className={shell.panel} data-shell-panel="">
      {!cards ? summary : null}
      {filterBar ?? ((tabs?.length || search || selects) ? <div className={shell.filters}>
        {tabs?.length ? <div className={shell.filterTabs} role="tablist" aria-label="Фильтры списка">
          {tabs.map(tab => <button
            key={tab.id}
            type="button"
            role="tab"
            className={shell.filterTab}
            data-active={activeTab === tab.id || undefined}
            aria-selected={activeTab === tab.id}
            onClick={() => onTabChange?.(tab.id)}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' ? <strong>{tab.count}</strong> : null}
          </button>)}
        </div> : null}
        {(search || selects) ? <div className={shell.filterTools}>
          {search ?? <span />}
          {selects ? <div className={shell.filterSelects}>{selects}</div> : null}
        </div> : null}
      </div> : null)}
      <div className={shell.body}>{children}</div>
      {footer ? <div className={shell.panelFooter}>{footer}</div> : null}
    </div>
  </div>
}

/** Compact search field for the shared filter bar. */
export function ShellSearchField({
  value,
  onChange,
  placeholder = 'Найти в списке',
  label = 'Поиск',
  soft = false,
  hint,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  label?: string
  soft?: boolean
  hint?: string
}) {
  return <label className={shell.filterSearch} data-soft={soft || undefined}>
    <ProtoIcon name="search" size={16} />
    <input
      type="search"
      aria-label={label}
      placeholder={placeholder}
      maxLength={200}
      value={value}
      onChange={event => onChange(event.target.value)}
    />
    {hint ? <kbd>{hint}</kbd> : null}
  </label>
}

/**
 * Detail page skeleton:
 * back above → plate (header + metrics only) → body section cards on the page grid.
 * Body is NEVER nested inside the outer plate (avoids double frames).
 */
export function DetailCardShell({
  media,
  title,
  subtitle,
  badge,
  chips,
  actions,
  metrics,
  children,
  stickyActions,
  layout = 'card',
  back,
}: {
  media?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  badge?: ReactNode
  chips?: ReactNode
  actions?: ReactNode
  metrics?: readonly ShellMetric[]
  children?: ReactNode
  stickyActions?: ReactNode
  /** `product` = large photo + chips + desktop actions beside the title (inventory item). */
  layout?: 'card' | 'product'
  /** In-content back control («← Товары»), sits above the card on the page grid. */
  back?: { label: string; onClick: () => void }
}) {
  const visibleMetrics = metrics?.filter(metric => {
    if (metric.value == null || metric.value === '' || metric.value === '—') return false
    return true
  }) ?? []
  const metricCount = visibleMetrics.length
  const product = layout === 'product'
  return <div className={shell.detailPage} data-layout={product ? 'product' : 'detail'} data-sticky={stickyActions ? true : undefined}>
    {back ? <button type="button" className={shell.detailBack} onClick={back.onClick}>← {back.label}</button> : null}
    <div className={shell.detail} data-layout={product ? 'product' : 'detail'}>
      <header className={shell.detailHead} data-product={product || undefined}>
        <div className={shell.detailIdentity} data-plain={!media || undefined} data-product={product || undefined}>
          {media ?? null}
          <div className={shell.detailCopy}>
            <div className={shell.detailTitleRow}>
              <div className={shell.detailTitleBlock}>
                <h2 className={shell.detailTitle}>{title}</h2>
                {badge}
              </div>
              {product && actions ? <div className={shell.detailActions} data-desktop-only>{actions}</div> : null}
            </div>
            {chips ? <div className={shell.detailChips}>{chips}</div> : null}
            {subtitle ? <p className={shell.detailSubtitle}>{subtitle}</p> : null}
          </div>
        </div>
        {!product && actions ? <div className={shell.detailActions}>{actions}</div> : null}
      </header>
      {metricCount ? <div className={shell.detailMetrics} style={{ '--shell-metrics': metricCount } as CSSProperties} data-count={metricCount} data-tiles={product || undefined}>
        {visibleMetrics.map(metric => <div key={metric.key} className={shell.metric} data-tile={product || undefined}>
          <p className={shell.metricCaption}>{metric.caption}</p>
          <p className={shell.metricValue} data-tone={metric.tone}>{metric.value}</p>
          {metric.note ? <p className={shell.metricNote}>{metric.note}</p> : null}
          {metric.pill ? <span className={shell.metricPill}>{metric.pill}</span> : null}
        </div>)}
      </div> : null}
    </div>
    {children ? <div className={shell.detailBody} data-product={product || undefined}>{children}</div> : null}
    {stickyActions ? <div className={shell.stickyBar} data-open>{stickyActions}</div> : null}
  </div>
}

export function DetailSection({ title, children }: { title?: ReactNode; children: ReactNode }) {
  return <section className={shell.detailSection}>
    {title ? <h3 className={shell.detailSectionTitle}>{typeof title === 'string' ? ruPrepText(title) : title}</h3> : null}
    <div className={shell.detailSectionBody}>{children}</div>
  </section>
}
