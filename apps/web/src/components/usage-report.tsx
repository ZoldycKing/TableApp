'use client'

import Link from 'next/link'
import {
  USAGE_LABEL,
  graceReserve,
  graceUsed,
  isOverLimit,
  usageRatio,
  type Plan,
  type UsageKind,
} from '@tableapp/schema'
import { useMemo, useState, useTransition } from 'react'
import { recountUsageAction } from '@/app/usage-actions'
import { usePlansUpgrade } from '@/components/plans-upgrade'
import { Badge, Button, formatRuDate, formatRuTime } from '@/components/ui'
import { ShellIcon } from './shell/icons'
import css from './apps-workspace.module.css'

/**
 * Страница расхода: компактные лимиты с полоской.
 * Смена тарифа — в окне (`PlansUpgradeProvider`), не отдельным блоком внизу.
 */

export type UsageNumbers = {
  rows: number
  tables: number
  publishedApps: number
  fileBytes: number
  appUsers: number
  countedAt: string
}

export type TableRow = {
  id: string
  name: string
  rows: number
  createdAt: string
  appName: string | null
}

type BarTone = 'ok' | 'warning' | 'reached'

function barTone(used: number, limit: number): BarTone {
  const ratio = usageRatio(used, limit)
  if (ratio >= 1) return 'reached'
  if (ratio >= 0.8) return 'warning'
  return 'ok'
}

function count(value: number): string {
  return value.toLocaleString('ru-RU')
}

export function bytes(value: number): string {
  const GB = 1024 ** 3
  const MB = 1024 ** 2
  if (value >= GB) {
    return `${(value / GB).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ГБ`
  }
  if (value >= MB) {
    return `${(value / MB).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`
  }
  if (value >= 1024) return `${Math.round(value / 1024).toLocaleString('ru-RU')} КБ`
  return `${count(value)} Б`
}

function stamped(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = formatRuDate(
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  )
  const clock = formatRuTime(
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
  )
  return day && clock ? `${day}, ${clock}` : day || clock
}

function createdLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const day = formatRuDate(
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  )
  return day ? `Создана ${day}` : ''
}

/** Доля заливки: при used>0 не меньше ~2%, чтобы 1% было видно. */
function fillPercent(used: number, limit: number): number {
  if (used <= 0) return 0
  const ratio = usageRatio(used, limit)
  if (ratio >= 1) return 100
  return Math.min(100, Math.max(ratio * 100, 2))
}

type LimitItem = {
  kind: UsageKind
  label: string
  used: number
  limit: number
  format: (value: number) => string
}

function LimitRow({ item }: { item: LimitItem }) {
  const tone = barTone(item.used, item.limit)
  const fill = fillPercent(item.used, item.limit)
  const valueText = `${item.format(item.used)} / ${item.format(item.limit)}`

  return (
    <li className={css.limitRow}>
      <div className={css.limitHead}>
        <span className={css.limitLabel}>{item.label}</span>
        <span className={css.limitValueHead}>
          <span className={`${css.limitValue} ${css[`limitTone_${tone}`]}`}>
            <span className={css.limitUsed}>{item.format(item.used)}</span>
            {' / '}
            {item.format(item.limit)}
          </span>
          {tone === 'reached' ? <Badge tone="bad">Заполнено</Badge> : null}
        </span>
      </div>
      <div
        className={`${css.limitBar} ${css[`limitBar_${tone}`]}`}
        role="progressbar"
        aria-label={item.label}
        aria-valuemin={0}
        aria-valuenow={item.used}
        aria-valuemax={item.limit}
        aria-valuetext={valueText}
      >
        <span className={css.limitBarFill} style={{ width: `${fill}%` }} />
      </div>
    </li>
  )
}

function criticalBanner(items: LimitItem[]): { text: string; kind: UsageKind } | null {
  const hot = items
    .map(item => ({ item, ratio: usageRatio(item.used, item.limit), tone: barTone(item.used, item.limit) }))
    .filter(entry => entry.tone !== 'ok')
    .sort((a, b) => b.ratio - a.ratio)
  if (hot.length === 0) return null
  if (hot.length === 1) {
    const { item } = hot[0]!
    const name = USAGE_LABEL[item.kind]
    return {
      kind: item.kind,
      text: `${name} заканчиваются: ${item.format(item.used)} из ${item.format(item.limit)}`,
    }
  }
  const names = hot.map(entry => USAGE_LABEL[entry.item.kind].toLocaleLowerCase('ru-RU'))
  return {
    kind: hot[0]!.item.kind,
    text: `Заканчиваются лимиты: ${names.join(', ')}`,
  }
}

export function UsageReport({
  plan,
  usage,
  byTable,
  canRecount,
}: {
  plan: Plan
  usage: UsageNumbers
  byTable: TableRow[]
  canRecount: boolean
}) {
  const { openPlans } = usePlansUpgrade()
  const [pending, startTransition] = useTransition()
  const [recounted, setRecounted] = useState<string | null>(null)
  const reserveSize = graceReserve(plan.limits.rows)
  const reserveUsed = graceUsed(usage.rows, plan.limits.rows)
  const over = isOverLimit(usage.rows, plan.limits.rows)
  const biggest = byTable.filter(table => table.rows > 0).slice(0, 5)

  const items = useMemo<LimitItem[]>(
    () => [
      { kind: 'rows', label: USAGE_LABEL.rows, used: usage.rows, limit: plan.limits.rows, format: count },
      { kind: 'fileBytes', label: USAGE_LABEL.fileBytes, used: usage.fileBytes, limit: plan.limits.fileBytes, format: bytes },
      {
        kind: 'publishedApps',
        label: 'Опубликованные приложения',
        used: usage.publishedApps,
        limit: plan.limits.publishedApps,
        format: count,
      },
      { kind: 'tables', label: USAGE_LABEL.tables, used: usage.tables, limit: plan.limits.tables, format: count },
    ],
    [plan.limits, usage.fileBytes, usage.publishedApps, usage.rows, usage.tables],
  )

  const banner = criticalBanner(items)

  return (
    <div className={css.usageStack}>
      {over ? (
        <section className={css.usageAlert} aria-labelledby="usage-over-title">
          <h2 id="usage-over-title" className={css.teamTitle}>Строки закончились</h2>
          <p className={css.hint}>
            Добавлять строки вручную и загружать файлы с данными сейчас нельзя.
            Заказы из приложения идут из аварийного резерва — {count(reserveUsed)} из {count(reserveSize)}.
          </p>
        </section>
      ) : null}

      {banner ? (
        <div className={css.usageCritical} role="status">
          <ShellIcon name="warning" className={css.usageCriticalIcon} />
          <p className={css.usageCriticalText}>{banner.text}</p>
          <button type="button" className={css.usageCriticalLink} onClick={() => openPlans()}>
            Сравнить тарифы
          </button>
        </div>
      ) : null}

      <section className={css.usageSection} aria-labelledby="usage-plan-title">
        <header className={css.usageSectionHead}>
          <h2 id="usage-plan-title" className={css.teamTitle}>Тариф «{plan.name}»</h2>
          <span className={css.usagePrice}>
            {plan.monthlyPrice === 0 ? 'бесплатно' : `${count(plan.monthlyPrice)} ₽ в месяц`}
          </span>
        </header>

        <ul className={css.limitList}>
          {items.map(item => (
            <LimitRow key={item.kind} item={item} />
          ))}
        </ul>
      </section>

      {biggest.length > 0 ? (
        <section className={css.usageSection} aria-labelledby="usage-biggest">
          <h2 id="usage-biggest" className={css.teamTitle}>Больше всего данных</h2>
          <ul className={css.usageBiggestList}>
            {biggest.map(table => (
              <li key={table.id}>
                <Link href={`/tables/${encodeURIComponent(table.id)}`} className={css.usageTableLink}>
                  <span className={css.usageTableMain}>
                    <span className={css.panelName}>{table.name}</span>
                    <span className={css.limitUsed}>{count(table.rows)}</span>
                  </span>
                  <span className={css.usageTableMeta}>
                    {table.appName ?? createdLabel(table.createdAt)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className={css.teamFoot}>Служебные записи в лимит не входят.</p>
        </section>
      ) : null}

      <footer className={css.usageFoot}>
        <span className={css.usageStamp}>
          {recounted ?? `Посчитано ${stamped(usage.countedAt)}`}
        </span>
        {canRecount ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            loading={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await recountUsageAction()
                setRecounted(
                  result.ok
                    ? `Пересчитано ${stamped(new Date().toISOString())}`
                    : 'Пересчитать не удалось',
                )
              })
            }
          >
            Пересчитать
          </Button>
        ) : null}
      </footer>
    </div>
  )
}

/** Кнопка в шапке страницы /usage. */
export function ChangePlanButton() {
  const { openPlans } = usePlansUpgrade()
  return (
    <Button type="button" variant="primary" size="sm" onClick={() => openPlans()}>
      Сменить тариф
    </Button>
  )
}
