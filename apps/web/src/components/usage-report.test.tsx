// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PLANS } from '@tableapp/schema'
import { UsageReport } from './usage-report'

vi.mock('@/app/usage-actions', () => ({ recountUsageAction: vi.fn() }))
afterEach(cleanup)
const usage = { rows: 25, tables: 5, publishedApps: 1, fileBytes: 0, appUsers: 0, countedAt: '2026-10-26T00:00:00Z' }

describe('usage limits without false alarms', () => {
  it('explains a full application allowance without suggesting the live app stopped', () => {
    render(<UsageReport plan={PLANS.free} usage={usage} byTable={[]} canRecount={false} />)
    expect(screen.getByText(/Лимит исчерпан — новые приложения на тарифе «Старт»/)).toBeTruthy()
    expect(screen.queryByText(/Место кончилось/)).toBeNull()
    expect(screen.queryByText(/Пользователи приложений/)).toBeNull()
    expect(screen.getAllByRole('progressbar').length).toBeGreaterThanOrEqual(4)
    expect(screen.queryByText(/100%/)).toBeNull()
    const apps = screen.getByRole('progressbar', { name: 'Опубликованные приложения' })
    expect(apps.getAttribute('aria-valuenow')).toBe('1')
    expect(apps.getAttribute('aria-valuemax')).toBe('1')
  })

  it('shows free remaining and a visible fill for small usage', () => {
    render(<UsageReport plan={PLANS.free} usage={usage} byTable={[]} canRecount={false} />)
    expect(screen.getByText(/свободно 1\s?975/)).toBeTruthy()
    const rows = screen.getByRole('progressbar', { name: 'Строки' })
    const fill = rows.querySelector('[class*="limitBarFill"]') as HTMLElement | null
    expect(fill).toBeTruthy()
    expect(fill!.style.width).not.toBe('0%')
  })

  it('still explains actual row overflow and the reserve', () => {
    render(<UsageReport plan={PLANS.free} usage={{ ...usage, rows: 2100 }} byTable={[]} canRecount={false} />)
    expect(screen.getByRole('heading', { name: 'Строки закончились' })).toBeTruthy()
    expect(screen.getByText(/Добавлять строки вручную и загружать файлы с данными сейчас нельзя/)).toBeTruthy()
    expect(screen.getByText(/Аварийный резерв/)).toBeTruthy()
    expect(document.body.textContent).toMatch(/2\s100 из/)
    expect(screen.getByRole('progressbar', { name: 'Аварийный резерв' })).toBeTruthy()
  })

  it('keeps next-plan copy short', () => {
    render(<UsageReport plan={PLANS.free} usage={usage} byTable={[{ id: 't1', name: 'Клиенты', rows: 12 }]} canRecount={false} />)
    expect(screen.queryByText(/Одна команда/)).toBeNull()
    expect(screen.getByText(/оплата скоро/)).toBeTruthy()
    expect(screen.getByText('Служебные записи в лимит не входят.')).toBeTruthy()
    expect(screen.queryByText(/Лимит исчерпан — удалите таблицу или смените тариф/)).toBeNull()
  })
})
