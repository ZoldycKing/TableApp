// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PLANS } from '@tableapp/schema'
import { UsageReport } from './usage-report'

vi.mock('@/app/usage-actions', () => ({ recountUsageAction: vi.fn() }))
const openPlans = vi.fn()
vi.mock('@/components/plans-upgrade', () => ({
  usePlansUpgrade: () => ({ openPlans, closePlans: vi.fn(), planId: 'free' }),
}))

afterEach(() => {
  cleanup()
  openPlans.mockReset()
})

const usage = { rows: 25, tables: 5, publishedApps: 1, fileBytes: 0, appUsers: 0, countedAt: '2026-10-26T00:00:00Z' }

describe('usage limits compact bars', () => {
  it('shows slash counts, progressbars and a filled badge without percent column', () => {
    render(<UsageReport plan={PLANS.free} usage={usage} byTable={[]} canRecount={false} />)
    const apps = screen.getByRole('progressbar', { name: 'Опубликованные приложения' })
    expect(apps.getAttribute('aria-valuetext')).toBe('1 / 1')
    expect(screen.getByText('Заполнено')).toBeTruthy()
    expect(screen.queryByText(/100%/)).toBeNull()
    expect(screen.queryByText(/Пользователи приложений/)).toBeNull()
    expect(screen.queryByText(/Лимит исчерпан/)).toBeNull()
    expect(screen.queryByRole('heading', { name: /Следующий тариф/ })).toBeNull()
    expect(screen.getAllByRole('progressbar').length).toBe(4)
    expect(apps.getAttribute('aria-valuenow')).toBe('1')
  })

  it('shows a critical banner at ≥80% and opens plans via text link', () => {
    render(
      <UsageReport
        plan={PLANS.free}
        usage={{ ...usage, tables: 9, publishedApps: 0 }}
        byTable={[]}
        canRecount={false}
      />,
    )
    expect(screen.getByText(/Таблицы заканчиваются: 9 из 10/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Сменить тариф' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Сравнить тарифы' }))
    expect(openPlans).toHaveBeenCalled()
  })

  it('keeps service footnote short, links heavy tables and still explains row overflow', () => {
    render(
      <UsageReport
        plan={PLANS.free}
        usage={{ ...usage, rows: 2100 }}
        byTable={[
          { id: 't1', name: 'Клиенты', rows: 12, createdAt: '2026-01-15T00:00:00Z', appName: 'Клиентский кабинет' },
          { id: 't2', name: 'Продажи', rows: 8, createdAt: '2026-02-01T00:00:00Z', appName: null },
        ]}
        canRecount={false}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Строки закончились' })).toBeTruthy()
    expect(screen.getByText('Служебные записи в лимит не входят.')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Клиенты/ }).getAttribute('href')).toBe('/tables/t1')
    expect(screen.getByText('Клиентский кабинет')).toBeTruthy()
    expect(screen.getByText(/Создана 01\.02\.2026/)).toBeTruthy()
    expect(document.body.textContent).toMatch(/2\s100\s*\/\s*2\s000/)
  })
})
