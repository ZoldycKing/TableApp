'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { loadFlowerReportsAction } from '@/app/flower-reports-actions'
import { DateRangeField } from '@/components/ui'
import {
  formatReportRangeLabel,
  type FlowerReportPayload,
  type FlowerReportPeriodKind,
} from '@/lib/flower-reports-shared'
import { FLOWER_TODAY_DAY } from '@/lib/flower-today-shared'
import { ListScreenShell } from './layout-shell'
import { usePublishedV2 } from './published-context'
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

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([`\uFEFF${content}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function FlowerReportsScreen({ app }: { app: AppV2 }) {
  const published = usePublishedV2()
  const [period, setPeriod] = useState<FlowerReportPeriodKind>('30d')
  const [custom, setCustom] = useState({ from: FLOWER_TODAY_DAY, to: FLOWER_TODAY_DAY })
  const [data, setData] = useState<FlowerReportPayload>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [bootstrapped, setBootstrapped] = useState(false)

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
  const denseChart = data.days.length > 14

  return (
    <div className={css.root} data-flower-reports>
      <ListScreenShell
        title="Отчёты"
        meta={formatReportRangeLabel(data.range)}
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
            onClick={() => downloadCsv(`flower-report-${data.range.from}_${data.range.to}.csv`, data.csv)}
          >
            Скачать CSV
          </button>
        </div>

        {data.empty && !loading ? (
          <p className={css.empty}>За выбранный период нет продаж и списаний.</p>
        ) : (
          <>
            <div className={css.kpis} aria-label="Показатели">
              {data.kpis.map(kpi => (
                <div key={kpi.key} className={css.kpi}>
                  <small>{kpi.label}</small>
                  <strong>{kpi.valueLabel}</strong>
                  <em data-tone={kpi.deltaTone}>{kpi.deltaLabel}</em>
                  {kpi.hint ? <span className={css.hint}>{kpi.hint}</span> : null}
                </div>
              ))}
            </div>

            <section className={css.section} aria-labelledby="flower-report-chart">
              <h2 id="flower-report-chart">Выручка по дням</h2>
              <div className={css.chart} data-dense={denseChart || undefined}>
                {data.days.map(day => (
                  <div key={day.day} className={css.barCol} title={`${day.label}: ${Math.round(day.revenue)} ₽`}>
                    <span
                      className={css.bar}
                      style={{ height: `${Math.max(2, Math.round((day.revenue / maxBar) * 100))}%` }}
                    />
                    <span className={css.barLabel}>{day.label}</span>
                  </div>
                ))}
              </div>
            </section>

            <div className={css.grid2}>
              <ReportTable
                title="Топ букетов"
                headers={['Букет', 'Кол-во', 'Выручка', 'Маржа']}
                rows={data.bouquets.map(row => [row.name, String(row.qty), row.revenueLabel, row.marginLabel])}
                numeric={[false, true, true, true]}
              />
              <ReportTable
                title="Списания по причинам"
                headers={['Причина', 'Сумма', 'Доля']}
                rows={data.writeoffs.map(row => [row.reason, row.amountLabel, row.shareLabel])}
                numeric={[false, true, true]}
              />
              <ReportTable
                title="Каналы"
                headers={['Канал', 'Выручка', 'Доля', 'Чеков']}
                rows={data.channels.map(row => [row.channel, row.revenueLabel, row.shareLabel, String(row.count)])}
                numeric={[false, true, true, true]}
              />
              <ReportTable
                title="Флористы"
                headers={['Флорист', 'Букетов']}
                rows={data.florists.map(row => [row.name, String(row.qty)])}
                numeric={[false, true]}
              />
            </div>
          </>
        )}
      </ListScreenShell>
    </div>
  )
}

function ReportTable({
  title,
  headers,
  rows,
  numeric,
}: {
  title: string
  headers: string[]
  rows: string[][]
  numeric: boolean[]
}) {
  const headingId = `flower-report-${title.replace(/\s+/g, '-').toLowerCase()}`
  return (
    <section className={css.section} aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {!rows.length ? <p className={css.empty}>Нет данных</p> : (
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
                      <td key={`${title}-${rowIndex}-${index}`} data-num={numeric[index] || undefined}>{cell}</td>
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
