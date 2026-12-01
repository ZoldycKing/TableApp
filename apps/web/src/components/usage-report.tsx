'use client'

import {
  graceReserve,
  graceUsed,
  isOverLimit,
  nextPlan,
  usageLevel,
  usageRatio,
  type Plan,
  type UsageLevel,
} from '@tableapp/schema'
import { useState, useTransition } from 'react'
import { recountUsageAction } from '@/app/usage-actions'
import { Button, formatRuDate, formatRuTime, ruPlural } from '@/components/ui'
import css from './apps-workspace.module.css'

/**
 * Страница расхода: цифры лимитов без декоративных progress-полос.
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

const TONE: Record<UsageLevel, { text: string; note: string | null }> = {
  ok: { text: css.limitOk, note: null },
  notice: {
    text: css.limitOk,
    note: 'Израсходовано больше двух третей.',
  },
  warning: {
    text: css.limitWarn,
    note: 'Лимит почти использован. Проверьте, хватит ли его для новых данных.',
  },
  reached: {
    text: css.limitReached,
    note: 'Лимит использован. Существующие данные остаются доступны.',
  },
}

function count(value: number): string {
  return value.toLocaleString('ru-RU')
}

export function bytes(value: number): string {
  const GB = 1024 ** 3
  const MB = 1024 ** 2
  if (value >= GB) return `${(value / GB).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} ГБ`
  if (value >= MB) return `${Math.round(value / MB).toLocaleString('ru-RU')} МБ`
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
  const level = usageLevel(used, limit)
  const tone = TONE[level]
  const percent = Math.round(usageRatio(used, limit) * 100)

  return (
    <li className={css.limitRow}>
      <div className={css.limitTop}>
        <span className={css.limitLabel}>{label}</span>
        <span className={`${css.limitValue} ${tone.text}`}>
          <span className={css.limitUsed}>{format(used)}</span>
          {' из '}
          {format(limit)}
          <span className={css.limitPct}>{percent}%</span>
        </span>
      </div>
      {tone.note ? (
        <p className={`${css.limitNote} ${tone.text}`}>
          {level === 'reached' ? reachedMessage ?? tone.note : tone.note}
        </p>
      ) : null}
    </li>
  )
}

function ReserveRow({ used, limit }: { used: number; limit: number }) {
  const percent = Math.round(usageRatio(used, limit) * 100)
  return (
    <li className={`${css.limitRow} ${css.limitReserve}`}>
      <div className={css.limitTop}>
        <span className={css.limitLabel}>Аварийный резерв</span>
        <span className={`${css.limitValue} ${css.limitWarn}`}>
          <span className={css.limitUsed}>{count(used)}</span>
          {' из '}
          {count(limit)}
          <span className={css.limitPct}>{percent}%</span>
        </span>
      </div>
      <p className={`${css.limitNote} ${css.limitWarn}`}>
        Тратится только заказами из приложения. Вручную и импортом его не пополнить и не потратить.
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

  return (
    <div className={css.usageStack}>
      {over ? (
        <section className={css.usageAlert} aria-labelledby="usage-over-title">
          <h2 id="usage-over-title" className={css.teamTitle}>Строки закончились</h2>
          <p className={css.hint}>
            Добавлять строки вручную и загружать файлы с данными сейчас нельзя.
            Заказы, которые оформляют ваши клиенты в приложении, продолжают приниматься
            из аварийного резерва — {count(reserveUsed)} из {count(reserveSize)}.
            Когда он кончится, перестанут приниматься и они.
          </p>
          <p className={css.hint}>
            Ничего из созданного не отключено: записи, приложения и файлы на месте,
            их можно смотреть, править, удалять и выгружать.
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
            reachedMessage="Лимит строк использован. Чтобы добавить новые, освободите место или обсудите другой тариф. Существующие записи доступны."
          />
          {over ? <ReserveRow used={reserveUsed} limit={reserveSize} /> : null}
          <LimitRow
            label="Файлы"
            used={usage.fileBytes}
            limit={plan.limits.fileBytes}
            format={bytes}
            reachedMessage="Место для новых файлов использовано. Загруженные файлы остаются доступны."
          />
          <LimitRow
            label="Опубликованные приложения"
            used={usage.publishedApps}
            limit={plan.limits.publishedApps}
            reachedMessage={`Опубликовано ${usage.publishedApps} из ${plan.limits.publishedApps}. Для следующего приложения нужен другой тариф. Текущие приложения продолжают работать.`}
          />
          <LimitRow
            label="Таблицы"
            used={usage.tables}
            limit={plan.limits.tables}
            reachedMessage="Лимит таблиц использован. Существующие таблицы доступны, новые можно создать после освобождения места или смены тарифа."
          />
        </ul>

        <div className={css.usageUsers}>
          <span className={css.limitLabel}>Пользователи приложений</span>
          <span className={css.limitValue}>
            <span className={css.limitUsed}>{count(usage.appUsers)}</span>
            <span className={css.limitPct}>не влияют на стоимость</span>
          </span>
        </div>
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
          <p className={css.teamFoot}>
            Считаются только ваши строки. Служебные записи — журнал изменений, сессии,
            история входов — в расход не входят.
          </p>
        </section>
      ) : null}

      {upgrade ? (
        <section className={css.usageNext} aria-labelledby="usage-next">
          <h2 id="usage-next" className={css.teamTitle}>Следующий тариф — «{upgrade.name}»</h2>
          <p className={css.hint}>{upgrade.fit}</p>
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
            <span className={css.limitUsed}>
              {upgrade.monthlyPrice === 0 ? 'бесплатно' : `${count(upgrade.monthlyPrice)} ₽ в месяц`}
            </span>
            <span className={css.teamFoot}> цена ориентировочная, оплата пока не подключена</span>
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
