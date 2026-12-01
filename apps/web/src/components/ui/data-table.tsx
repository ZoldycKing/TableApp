import type { ReactNode } from 'react'
import css from './ui.module.css'

export function DataTable({
  columns, rows, caption,
}: {
  caption?: string
  columns: { key: string; label: string; numeric?: boolean }[]
  rows: Record<string, ReactNode>[]
}) {
  return (
    <div className={css.tableWrap}>
      <div className={css.tableScroll} data-edge="end">
        <table className={css.table}>
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead>
            <tr>{columns.map(column => <th key={column.key} scope="col">{column.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {columns.map(column => (
                  <td key={column.key} className={column.numeric ? css.num : undefined}>{row[column.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className={css.tableCards} aria-label={caption}>
        {rows.map((row, index) => (
          <li key={index} className={css.tableCard}>
            {columns.map(column => (
              <div key={column.key} className={css.tableCardRow} data-numeric={column.numeric || undefined}>
                <span className={css.tableCardLabel}>{column.label}</span>
                <span className={column.numeric ? css.num : undefined}>{row[column.key]}</span>
              </div>
            ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
