// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MetricStrip } from './metric-strip'

afterEach(() => cleanup())

describe('MetricStrip', () => {
  it('renders equal columns with labels, values and bad flag', () => {
    render(
      <MetricStrip
        label="Показатели"
        items={[
          { key: 'tables', label: 'Таблицы', value: '4' },
          { key: 'records', label: 'Записи', value: '120', href: '/app/records' },
          { key: 'due', label: 'Просрочено', value: '2', bad: true },
        ]}
      />,
    )
    const group = screen.getByRole('group', { name: 'Показатели' })
    expect(group.style.gridTemplateColumns).toBe('repeat(3, minmax(0, 1fr))')
    expect(within(group).getByText('Таблицы').nextElementSibling?.textContent).toBe('4')
    expect(within(group).getByText('Просрочено').nextElementSibling?.hasAttribute('data-bad')).toBe(true)
    expect(within(group).getByText('Записи').nextElementSibling?.hasAttribute('data-bad')).toBe(false)
  })

  it('renders a cell as a link only when href is provided', () => {
    render(
      <MetricStrip
        items={[
          { key: 'a', label: 'Таблицы', value: '4', href: '/app/tables' },
          { key: 'b', label: 'Приложения', value: '1' },
        ]}
      />,
    )
    const link = screen.getByRole('link', { name: /Таблицы/ })
    expect(link.getAttribute('href')).toBe('/app/tables')
    expect(screen.queryByRole('link', { name: /Приложения/ })).toBeNull()
  })
})
