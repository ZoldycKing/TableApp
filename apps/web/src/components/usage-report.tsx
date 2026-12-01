'use client'

import {
  graceReserve,
  graceUsed,
  isOverLimit,
  nextPlan,
  usageRatio,
  type Plan,
} from '@tableapp/schema'
import { useState, useTransition } from 'react'
import { recountUsageAction } from '@/app/usage-actions'
import { Button, formatRuDate, formatRuTime, ruPlural } from '@/components/ui'
import css from './apps-workspace.module.css'

/**
 * Страница расхода: лимиты с тонкой полоской прогресса.
 * Порядок: сколько трачу → что будет дальше (следующий тариф).
 */

export type UsageNumbers = {
  rows: number
  tables: number
  publishedApps: number
  fileBytes: number
  appUsers: number
  countedAt: string
}

export type TableRow = { id: string; name: string; rows: number }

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

/** Доля заливки: при used>0 не меньше ~2%, чтобы 1% было видно. */
function fillPercent(used: number, limit: number): number {
  if (used <= 0) return 0
  const ratio = usageRatio(used, limit)
  if (ratio >= 1) return 100
  return Math.min(100, Math.max(ratio * 100, 2))
}

function LimitRow({
  label,
  used,
  limit,
  format = count,
  reachedMessage,
}: {
  label: string
  used: number
  limit: number
  format?: (value: number) => string
  reachedMessage?: string
}) {
  const tone = barTone(used, limit)
  const free = Math.max(0, limit - used)
  const fill = fillPercent(used, limit)
  const valueText = `${format(used)} из ${format(limit)}`

  return (
    <li className={css.limitRow}>
      <div className={css.limitHead}>
        <span className={css.limitLabel}>{label}</span>
        <span className={`${css.limitValue} ${css[`limitTone_${tone}`]}`}>
          <span className={css.limitUsed}>{format(used)}</span>
          {' из '}
          {format(limit)}
        </span>
      </div>
      <div
        className={`${css.limitBar} ${css[`limitBar_${tone}`]}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuenow={used}
        aria-valuemax={limit}
        aria-valuetext={valueText}
      >
        <span className={css.limitBarFill} style={{ width: `${fill}%` }} />
      </div>
      <p className={css.limitFree}>свободно {format(free)}</p>
      {tone === 'reached' && reachedMessage ? (
        <p className={`${css.limitNote} ${css.limitTone_reached}`}>{reachedMessage}</p>
      ) : null}
    </li>
  )
}

function ReserveRow({ used, limit }: { used: number; limit: number }) {
  const tone = barTone(used, limit)
  const free = Math.max(0, limit - used)
  const fill = fillPercent(used, limit)
  const valueText = `${count(used)} из ${count(limit)}`

  return (
    <li className={`${css.limitRow} ${css.limitReserve}`}>
      <div className={css.limitHead}>
        <span className={css.limitLabel}>Аварийный резерв</span>
        <span className={`${css.limitValue} ${css.limitTone_warning}`}>
          <span className={css.limitUsed}>{count(used)}</span>
          {' из '}
          {count(limit)}
        </span>
      </div>
      <div
        className={`${css.limitBar} ${css[`limitBar_${tone === 'ok' ? 'warning' : tone}`]}`}
        role="progressbar"
        aria-label="Аварийный резерв"
        aria-valuemin={0}
        aria-valuenow={used}
        aria-valuemax={limit}
        aria-valuetext={valueText}
      >
        <span className={css.limitBarFill} style={{ width: `${fill}%` }} />
      </div>
      <p className={css.limitFree}>свободно {count(free)}</p>
      <p className={`${css.limitNote} ${css.limitTone_warning}`}>
        Только для заказов из приложения.
      </p>
    </li>
  )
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
  const [pending, startTransition] = useTransition()
  const [recounted, setRecounted] = useState<string | null>(null)
  const upgrade = nextPlan(plan.id)
  const reserveSize = graceReserve(plan.limits.rows)
  const reserveUsed = graceUsed(usage.rows, plan.limits.rows)
  const over = isOverLimit(usage.rows, plan.limits.rows)
  const biggest = byTable.filter(table => table.rows > 0).slice(0, 8)
  const nextApps = upgrade?.name ?? 'следующем'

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

      <section className={css.usageSection} aria-labelledby="usage-plan-title">
        <header className={css.usageSectionHead}>
          <h2 id="usage-plan-title" className={css.teamTitle}>Тариф «{plan.name}»</h2>
          <span className={css.usagePrice}>
            {plan.monthlyPrice === 0 ? 'бесплатно' : `${count(plan.monthlyPrice)} ₽ в месяц`}
          </span>
        </header>

        <ul className={css.limitList}>
          <LimitRow
            label="Строки"
            used={usage.rows}
            limit={plan.limits.rows}
            reachedMessage="Лимит исчерпан — удалите строки или смените тариф"
          />
          {over ? <ReserveRow used={reserveUsed} limit={reserveSize} /> : null}
          <LimitRow
            label="Файлы"
            used={usage.fileBytes}
            limit={plan.limits.fileBytes}
            format={bytes}
            reachedMessage="Лимит исчерпан — удалите файлы или смените тариф"
          />
          <LimitRow
            label="Опубликованные приложения"
            used={usage.publishedApps}
            limit={plan.limits.publishedApps}
            reachedMessage={`Лимит исчерпан — новые приложения на тарифе «${nextApps}»`}
          />
          <LimitRow
            label="Таблицы"
            used={usage.tables}
            limit={plan.limits.tables}
            reachedMessage="Лимит исчерпан — удалите таблицу или смените тариф"
          />
        </ul>
      </section>

      {biggest.length > 0 ? (
        <section className={css.usageSection} aria-labelledby="usage-biggest">
          <h2 id="usage-biggest" className={css.teamTitle}>Больше всего данных</h2>
          <ul className={css.panelList}>
            {biggest.map(table => (
              <li key={table.id} className={css.usageTableRow}>
                <span className={css.panelName}>{table.name}</span>
                <span className={css.limitUsed}>{count(table.rows)}</span>
              </li>
            ))}
          </ul>
          <p className={css.teamFoot}>Служебные записи в лимит не входят.</p>
        </section>
      ) : null}

      {upgrade ? (
        <section className={css.usageNext} aria-labelledby="usage-next">
          <h2 id="usage-next" className={css.teamTitle}>Следующий тариф — «{upgrade.name}»</h2>
          <ul className={css.usageNextGrid}>
            <li>
              {count(upgrade.limits.rows)}{' '}
              {ruPlural(upgrade.limits.rows, 'строка', 'строки', 'строк')}
            </li>
            <li>{bytes(upgrade.limits.fileBytes)} файлов</li>
            <li>
              {upgrade.limits.publishedApps}{' '}
              {ruPlural(upgrade.limits.publishedApps, 'приложение', 'приложения', 'приложений')}
            </li>
            <li>
              {upgrade.limits.tables}{' '}
              {ruPlural(upgrade.limits.tables, 'таблица', 'таблицы', 'таблиц')}
            </li>
          </ul>
          <p className={css.usageNextPrice}>
            <span className={css.usageNextAmount}>
              {upgrade.monthlyPrice === 0 ? 'бесплатно' : `${count(upgrade.monthlyPrice)} ₽ в месяц`}
            </span>
            <span className={css.teamFoot}> · оплата скоро</span>
          </p>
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
