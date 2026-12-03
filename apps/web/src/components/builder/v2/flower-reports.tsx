'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { loadFlowerReportsAction } from '@/app/flower-reports-actions'
import { DateRangeField } from '@/components/ui'
import { flowerMoney } from '@/lib/flower-money'
import {
  addCalendarDays,
  formatCompactRubles,
  formatReportRangeLabel,
  type FlowerReportPayload,
  type FlowerReportPeriodKind,
} from '@/lib/flower-reports-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
import { ProtoIcon } from '../prototype/icons'
import css from './flower-reports.module.css'

const EMPTY: FlowerReportPayload = {
  range: { from: FLOWER_TODAY_DAY, to: FLOWER_TODAY_DAY },
  previous: { from: FLOWER_TODAY_DAY, to: FLOWER_TODAY_DAY },
  empty: true,
  kpis: [],
  days: [],
  bouquets: [],
  writeoffs: [],
  channels: [],
  florists: [],
  csv: '',
}

const PERIODS: { id: FlowerReportPeriodKind; label: string }[] = [
  { id: 'today', label: 'Сегодня' },
  { id: '7d', label: '7 дней' },
  { id: '30d', label: '30 дней' },
  { id: 'custom', label: 'Период' },
]

function startOfWeek(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  const day = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - day)
  return date.toISOString().slice(0, 10)
}

function startOfMonth(iso: string) {
  return `${iso.slice(0, 8)}01`
}

function endOfMonth(iso: string) {
  const match = /^(\d{4})-(\d{2})/.exec(iso)
  if (!match) return iso
  const last = new Date(Date.UTC(Number(match[1]), Number(match[2]), 0))
  return last.toISOString().slice(0, 10)
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function niceTicks(max: number) {
  const ceiling = Math.max(1000, max)
  const step = ceiling / 3
  const niceStep = step >= 10_000 ? Math.ceil(step / 5000) * 5000
    : step >= 1000 ? Math.ceil(step / 1000) * 1000
      : Math.ceil(step / 100) * 100
  const top = Math.max(niceStep * 3, Math.ceil(ceiling / niceStep) * niceStep)
  return [top, top * 2 / 3, top / 3, 0]
}

export function FlowerReportsScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const [period, setPeriod] = useState<FlowerReportPeriodKind>('30d')
  const [custom, setCustom] = useState({ from: FLOWER_TODAY_DAY, to: FLOWER_TODAY_DAY })
  const [data, setData] = useState<FlowerReportPayload>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bootstrapped, setBootstrapped] = useState(false)
  const [hoverDay, setHoverDay] = useState<string | null>(null)

  useEffect(() => {
    if (bootstrapped || typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const periodParam = params.get('reportPeriod')
    const from = params.get('reportFrom')
    const to = params.get('reportTo')
    if (periodParam === 'today' || periodParam === '7d' || periodParam === '30d' || periodParam === 'custom') {
      setPeriod(periodParam)
    }
    if (from && to) {
      setCustom({ from, to })
      setPeriod('custom')
    }
    setBootstrapped(true)
  }, [bootstrapped])

  const reload = useCallback(async () => {
    if (!published?.slug || !app.flower?.reportsScreenId) {
      setLoading(false)
      setData(EMPTY)
      setError('')
      return
    }
    setLoading(true)
    setError('')
    const result = await loadFlowerReportsAction(published.slug, {
      period,
      from: custom.from,
      to: custom.to,
    })
    if (result.ok) setData(result.data)
    else setError(result.error)
    setLoading(false)
  }, [published?.slug, app.flower?.reportsScreenId, period, custom.from, custom.to])

  useEffect(() => {
    if (!bootstrapped) return
    void reload()
  }, [reload, bootstrapped, published?.revision, published?.dataVersion])

  const maxBar = useMemo(() => Math.max(1, ...data.days.map(day => day.revenue)), [data.days])
  const ticks = useMemo(() => niceTicks(maxBar), [maxBar])
  const chartMax = ticks[0] || maxBar
  const labelIndexes = useMemo(() => {
    const count = data.days.length
    if (count <= 1) return count === 1 ? [0] : []
    const marks = count <= 7 ? count : count <= 14 ? 4 : 5
    const set = new Set<number>()
    for (let i = 0; i < marks; i += 1) {
      set.add(Math.round((i * (count - 1)) / (marks - 1)))
    }
    return [...set].sort((a, b) => a - b)
  }, [data.days.length])

  const presets = useMemo(() => {
    const today = FLOWER_TODAY_DAY
    const weekFrom = startOfWeek(today)
    const monthFrom = startOfMonth(today)
    const prevMonthEnd = addCalendarDays(monthFrom, -1)
    const prevMonthFrom = startOfMonth(prevMonthEnd)
    return [
      { id: 'week', label: 'Эта неделя', range: { from: weekFrom, to: today } },
      { id: 'month', label: 'Этот месяц', range: { from: monthFrom, to: today } },
      { id: 'prev-month', label: 'Прошлый месяц', range: { from: prevMonthFrom, to: prevMonthEnd } },
    ] as const
  }, [])

  const exportCsv = () => {
    if (data.empty) return
    downloadCsv(`flower-report-${data.range.from}_${data.range.to}.csv`, data.csv)
  }

  const hourlyChart = data.range.from === data.range.to

  return (
    <div className={css.root} data-flower-reports>
      <ListScreenShell
        title="Отчёты"
        meta={formatReportRangeLabel(data.range)}
        actions={(
          <button
            type="button"
            className={css.exportIcon}
            disabled={loading || data.empty}
            aria-label="Скачать CSV"
            onClick={exportCsv}
          >
            <ProtoIcon name="download" size={18} />
          </button>
        )}
        footer={error ? <p role="alert" className={css.error}>{error}</p> : loading ? <p className={css.status}>Загружаем…</p> : null}
      >
        <div className={css.toolbar}>
          <div className={css.periods} role="group" aria-label="Период">
            {PERIODS.map(item => (
              <button
                key={item.id}
                type="button"
                className={css.period}
                data-active={period === item.id || undefined}
                aria-pressed={period === item.id}
                onClick={() => setPeriod(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          {period === 'custom' ? (
            <div className={css.rangeField} data-flower-report-range>
              <DateRangeField
                label="Даты"
                labelHidden
                compact
                months={2}
                presets={presets}
                from={custom.from}
                to={custom.to}
                max={FLOWER_TODAY_DAY}
                onChange={next => setCustom({ from: next.from || custom.from, to: next.to || next.from || custom.to })}
              />
            </div>
          ) : null}
          <button
            type="button"
            className={css.exportBtn}
            disabled={loading || data.empty}
            onClick={exportCsv}
          >
            Скачать CSV
          </button>
        </div>

        {data.empty && !loading ? (
          <div className={css.empty} role="status">
            <span className={css.emptyIcon} aria-hidden><ProtoIcon name="chart" size={20} /></span>
            <span>За выбранный период нет продаж и списаний.</span>
            <button type="button" className={css.emptyBtn} onClick={() => setPeriod('30d')}>Показать 30 дней</button>
          </div>
        ) : (
          <>
            <div className={css.kpis} aria-label="Показатели">
              {data.kpis.map(kpi => (
                <div key={kpi.key} className={css.kpi}>
                  <small>{kpi.label}</small>
                  <strong>{kpi.valueLabel}</strong>
                  <em data-tone={kpi.deltaTone}>{kpi.deltaLabel}</em>
                  {kpi.deltaTone !== 'empty' ? <span className={css.caption}>{kpi.deltaCaption}</span> : null}
                  {kpi.hint ? <span className={css.hint}>{kpi.hint}</span> : null}
                </div>
              ))}
            </div>

            <section className={css.section} aria-labelledby="flower-report-chart">
              <h2 id="flower-report-chart">{hourlyChart ? 'Выручка по часам' : 'Выручка по дням'}</h2>
              <div className={css.chartWrap}>
                <div className={css.yAxis} aria-hidden>
                  {ticks.map((tick, index) => (
                    <span
                      key={`y-${tick}-${index}`}
                      className={css.yTick}
                      data-edge={index === 0 ? 'top' : index === ticks.length - 1 ? 'bottom' : undefined}
                      style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                    >
                      {formatCompactRubles(tick)}
                    </span>
                  ))}
                </div>
                <div className={css.chart}>
                  <div className={css.plot}>
                    {ticks.slice(0, -1).map((tick, index) => (
                      <span
                        key={`grid-${tick}-${index}`}
                        className={css.gridline}
                        style={{ top: `${(index / (ticks.length - 1)) * 100}%` }}
                      />
                    ))}
                    <div className={css.bars}>
                      {data.days.map(day => {
                        const active = hoverDay === day.day
                        const heightPct = chartMax > 0 ? (day.revenue / chartMax) * 100 : 0
                        const tipLabel = hourlyChart
                          ? `${day.label}:00`
                          : formatReportRangeLabel({ from: day.day, to: day.day })
                        return (
                          <div key={day.day} className={css.barSlot}>
                            {active ? (
                              <span className={css.tooltip} role="tooltip">
                                {tipLabel} · {flowerMoney(day.revenue)}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              className={css.bar}
                              style={{ height: `${heightPct}%` }}
                              aria-label={`${tipLabel}: ${flowerMoney(day.revenue)}`}
                              onMouseEnter={() => setHoverDay(day.day)}
                              onMouseLeave={() => setHoverDay(current => current === day.day ? null : current)}
                              onFocus={() => setHoverDay(day.day)}
                              onBlur={() => setHoverDay(current => current === day.day ? null : current)}
                              onClick={() => setHoverDay(day.day)}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  <div className={css.xLabels} aria-hidden>
                    {labelIndexes.map(index => {
                      const day = data.days[index]
                      if (!day) return null
                      const last = data.days.length - 1
                      const edge = index === 0 ? 'start' : index === last ? 'end' : undefined
                      const left = last <= 0 ? 0 : (index / last) * 100
                      return (
                        <span
                          key={`label-${day.day}`}
                          className={css.barLabel}
                          data-edge={edge}
                          style={{ left: `${left}%` }}
                        >
                          {day.label}
                        </span>
                      )
                    })}
                  </div>
                </div>
              </div>
            </section>

            <div className={css.grid2}>
              <ReportTable
                title="Топ букетов"
                emptyLabel="Продаж не было"
                headers={['Букет', 'Кол-во', 'Выручка', 'Маржа']}
                rows={data.bouquets.map(row => [row.name, String(row.qty), row.revenueLabel, row.marginLabel])}
                numeric={[false, true, true, true]}
                isEmpty={!data.bouquets.length}
              />
              <WriteoffTable rows={data.writeoffs} />
              <ReportTable
                title="Каналы"
                emptyLabel="Продаж не было"
                headers={['Канал', 'Выручка', 'Доля', 'Чеков']}
                rows={data.channels.map(row => [row.channel, row.revenueLabel, row.shareLabel, String(row.count)])}
                numeric={[false, true, true, true]}
                isEmpty={data.channels.every(row => row.revenue <= 0)}
              />
              <ReportTable
                title="Флористы"
                emptyLabel="Сборок не было"
                headers={['Флорист', 'Букетов']}
                rows={data.florists.map(row => [row.name, String(row.qty)])}
                numeric={[false, true]}
                isEmpty={!data.florists.length}
              />
            </div>
          </>
        )}
      </ListScreenShell>
    </div>
  )
}

function WriteoffTable({
  rows,
}: {
  rows: FlowerReportPayload['writeoffs']
}) {
  const total = rows.reduce((sum, row) => sum + row.amount, 0)
  const empty = total <= 0
  return (
    <section className={css.section} aria-labelledby="flower-report-writeoffs">
      <h2 id="flower-report-writeoffs">Списания по причинам</h2>
      {empty ? <p className={css.none}>Списаний не было</p> : (
        <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead>
                <tr>
                  <th>Причина</th>
                  <th data-num>Сумма</th>
                  <th data-num>Доля</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(row => (
                  <tr key={row.reason}>
                    <td>{row.reason}</td>
                    <td data-num>{row.amountLabel}</td>
                    <td data-num>
                      <span className={css.shareCell}>
                        <span>{row.shareLabel}</span>
                        <span className={css.shareBar} aria-hidden>
                          <span className={css.shareFill} style={{ width: `${row.share}%` }} />
                        </span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={css.cards}>
            {rows.map(row => (
              <article key={`card-${row.reason}`} className={css.card}>
                <strong>{row.reason}</strong>
                <div className={css.cardMeta}>
                  <span>Сумма: {row.amountLabel}</span>
                  <span>Доля: {row.shareLabel}</span>
                </div>
                <span className={css.shareBar} aria-hidden>
                  <span className={css.shareFill} style={{ width: `${row.share}%` }} />
                </span>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}

function ReportTable({
  title,
  headers,
  rows,
  numeric,
  emptyLabel = 'Нет данных',
  isEmpty,
}: {
  title: string
  headers: string[]
  rows: string[][]
  numeric: boolean[]
  emptyLabel?: string
  isEmpty?: boolean
}) {
  const headingId = `flower-report-${title.replace(/\s+/g, '-').toLowerCase()}`
  const empty = isEmpty ?? !rows.length
  return (
    <section className={css.section} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {empty ? <p className={css.none}>{emptyLabel}</p> : (
        <>
          <div className={css.tableWrap}>
            <table className={css.table}>
              <thead>
                <tr>
                  {headers.map((header, index) => (
                    <th key={header} data-num={numeric[index] || undefined}>{header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, rowIndex) => (
                  <tr key={`${title}-${rowIndex}`}>
                    {row.map((cell, index) => (
                      <td
                        key={`${title}-${rowIndex}-${index}`}
                        data-num={numeric[index] || undefined}
                        className={numeric[index] ? css.numCell : undefined}
                      >
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={css.cards}>
            {rows.map((row, rowIndex) => (
              <article key={`${title}-card-${rowIndex}`} className={css.card}>
                <strong>{row[0]}</strong>
                <div className={css.cardMeta}>
                  {headers.slice(1).map((header, index) => (
                    <span key={`${title}-meta-${rowIndex}-${header}`}>{header}: {row[index + 1]}</span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
