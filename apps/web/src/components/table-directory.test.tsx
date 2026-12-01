// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  rename: vi.fn(),
  remove: vi.fn(),
  createApp: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
  openPlans: vi.fn(),
}))
vi.mock('@/app/actions', () => ({
  createTableAction: mocks.create,
  renameTableAction: mocks.rename,
  deleteTableAction: mocks.remove,
}))
vi.mock('@/app/app-actions', () => ({ createAppAction: mocks.createApp }))
vi.mock('@/components/plans-upgrade', () => ({
  usePlansUpgrade: () => ({ openPlans: mocks.openPlans, closePlans: vi.fn(), planId: 'free' }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }) }))
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: ReactNode } & Record<string, unknown>) => <a href={href} {...rest}>{children}</a> }))

const { TableDirectory } = await import('./table-directory')
const { TableOverview } = await import('./table-overview')
const tables = [{ id: 'tbl_services', name: 'Услуги', icon: 'tag', rowCount: 12, fieldCount: 2,
  createdAt: '2026-10-01T12:00:00.000Z', updatedAt: '2026-10-19T12:00:00.000Z',
  fields: [{ id: 'fld_title', name: 'Название', type: 'text', description: null }, { id: 'fld_price', name: 'Цена', type: 'number', description: null }], apps: [], relations: [] }]

afterEach(cleanup)
beforeEach(() => {
  mocks.create.mockReset()
  mocks.rename.mockReset()
  mocks.remove.mockReset()
  mocks.createApp.mockReset()
  mocks.push.mockReset()
  mocks.refresh.mockReset()
  mocks.openPlans.mockReset()
})

describe('business table directory', () => {
  it('lets a viewer open existing data while hiding write entry points', () => {
    render(<TableDirectory tables={tables} canCreate={false} />)
    expect(screen.getByRole('link', { name: 'Услуги' }).getAttribute('href')).toBe('/t/tbl_services?readonly=1')
    expect(screen.getByText(/12 записей/).textContent).toContain('12')
    expect(screen.queryByRole('button', { name: 'Новая таблица' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Импорт' })).toBeNull()
    expect(screen.queryByRole('link', { name: 'Выбрать шаблон' })).toBeNull()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('creates through the existing authorized action and opens the returned table', async () => {
    mocks.create.mockResolvedValue({ ok: true, tableId: 'tbl_created' })
    render(<TableDirectory tables={tables} canCreate />)
    fireEvent.click(screen.getByRole('button', { name: 'Новая таблица' }))
    fireEvent.change(screen.getByLabelText('Название таблицы'), { target: { value: '  Клиенты  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/t/tbl_created'))
    expect(mocks.create).toHaveBeenCalledExactlyOnceWith('Клиенты')
  })

  it('keeps the name and business page when the server rejects creation', async () => {
    mocks.create.mockResolvedValue({ ok: false, error: 'Лимит таблиц исчерпан' })
    render(<TableDirectory tables={[]} canCreate />)
    fireEvent.click(screen.getByRole('button', { name: 'Новая таблица' }))
    fireEvent.change(screen.getByLabelText('Название таблицы'), { target: { value: 'Клиенты' } })
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Лимит таблиц исчерпан')
    expect((screen.getByLabelText('Название таблицы') as HTMLInputElement).value).toBe('Клиенты')
    expect(mocks.push).not.toHaveBeenCalled()
  })

  it('opens the plans modal when create returns LIMIT_REACHED', async () => {
    mocks.create.mockResolvedValue({
      ok: false,
      error: 'Лимит таблиц на тарифе «Бесплатный» — 10. На «Старте» — 30.',
      code: 'LIMIT_REACHED',
      resource: 'tables',
      plan: 'free',
      used: 10,
      limit: 10,
      nextPlan: 'start',
    })
    render(<TableDirectory tables={[]} canCreate />)
    fireEvent.click(screen.getByRole('button', { name: 'Новая таблица' }))
    fireEvent.change(screen.getByLabelText('Название таблицы'), { target: { value: 'Клиенты' } })
    fireEvent.click(screen.getByRole('button', { name: 'Создать' }))
    await waitFor(() => expect(mocks.openPlans).toHaveBeenCalled())
    expect(mocks.openPlans.mock.calls[0]![0]).toMatchObject({
      resource: 'tables',
      notice: expect.stringContaining('Лимит таблиц'),
    })
    expect(mocks.push).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Новая таблица' })).toBeNull()
  })

  it('opens editable data directly and keeps settings in the actions menu', () => {
    render(<TableDirectory tables={tables} canCreate />)
    expect(screen.getByRole('link', { name: 'Услуги' }).getAttribute('href')).toBe('/t/tbl_services')
    fireEvent.click(screen.getByRole('button', { name: 'Действия с «Услуги»' }))
    expect(screen.getByRole('menuitem', { name: 'Открыть' }).getAttribute('href')).toBe('/t/tbl_services')
    expect(screen.getByRole('menuitem', { name: 'Настройки' }).getAttribute('href')).toBe('/tables/tbl_services')
    expect(screen.getByRole('menuitem', { name: 'Переименовать' })).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Удалить' })).toBeTruthy()
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('keeps create in the header and import under the flat list', () => {
    render(<TableDirectory tables={tables} canCreate />)
    expect(screen.getByRole('button', { name: 'Новая таблица' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Загрузить Excel или CSV' }).getAttribute('href')).toBe('/import')
    expect(screen.getByRole('link', { name: 'Выбрать шаблон' }).getAttribute('href')).toBe('/templates')
    expect(screen.getByText(/Изменена 19\.10\.2026/)).toBeTruthy()
  })

  it('returns from metadata to the same table without another editing choice', () => {
    render(<TableOverview table={tables[0]!} canEdit />)
    expect(screen.getByRole('link', { name: 'Открыть таблицу' }).getAttribute('href')).toBe('/t/tbl_services')
    expect(screen.queryByRole('button', { name: 'Редактировать' })).toBeNull()
  })

  it('hides editor and application creation for viewers on the overview', () => {
    render(<TableOverview table={tables[0]!} canEdit={false} />)
    expect(screen.queryByRole('button', { name: 'Редактировать' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Подготовить приложение' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Открыть таблицу' }).getAttribute('href')).toBe('/t/tbl_services?readonly=1')
  })

  it('prepares a real application and opens its builder after server success', async () => {
    mocks.createApp.mockResolvedValue({ ok: true, appId: 'app_services' })
    render(<TableOverview table={tables[0]!} canEdit />)
    fireEvent.click(screen.getByRole('button', { name: 'Подготовить приложение' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/apps/app_services'))
    expect(mocks.createApp).toHaveBeenCalledExactlyOnceWith('tbl_services')
  })

  it('groups fields of one source table in one relation block', () => {
    const relation = { sourceId: 'tbl_services', sourceName: 'Услуги', multiple: false }
    render(<TableOverview table={{ ...tables[0]!, relations: [
      { ...relation, fieldId: 'fld_master', fieldName: 'Мастер', targetId: 'tbl_masters', targetName: 'Мастера' },
      { ...relation, fieldId: 'fld_type', fieldName: 'Категория', targetId: 'tbl_types', targetName: 'Категории' },
    ] }} canEdit />)
    expect(screen.getAllByRole('heading', { name: 'Эта таблица использует данные других таблиц' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Мастера' }).getAttribute('href')).toBe('/tables/tbl_masters')
    expect(screen.getByRole('link', { name: 'Категории' }).getAttribute('href')).toBe('/tables/tbl_types')
  })
})
