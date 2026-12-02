// @vitest-environment jsdom
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ImportScreen } from './import-screen'
import { moreProblemsLabel, Results } from './parts'
import { PrepareApp } from '../prepare-app'
import type { Field } from '@tableapp/schema'
import type { SheetSetup } from '@/lib/import-plan'

const mocks = vi.hoisted(() => ({ inspect: vi.fn(), read: vi.fn(), quota: vi.fn(), import: vi.fn(), create: vi.fn(), push: vi.fn() }))
vi.mock('@/app/import-actions', () => ({ inspectWorkbookAction: mocks.inspect, readSheetsAction: mocks.read, quotaAction: mocks.quota, importSheetAction: mocks.import }))
vi.mock('@/app/app-actions', () => ({ createTablesAppAction: mocks.create }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }))

const grid = [['Товар', 'Категория', 'Цена', 'Остаток'], ['Ежедневник А5', 'Ежедневники', '1200', '8'], ['Блокнот', 'Блокноты', '680', '15']]
const sheet = (name = 'Товары', hidden = false) => ({ name, hidden, rows: 2, columns: 4, header: grid[0]!, blockers: [], notes: [], pendingFormulas: [], errorCells: [], structure: [], structureMeta: {} })
const blankFixes = { formulaValues: {}, errorPolicy: 'blank' as const, errorValues: {} }
const setupOf = (patch: Partial<SheetSetup> & Pick<SheetSetup, 'name' | 'destination' | 'outcome'>): SheetSetup => ({
  grid,
  sourceGrid: grid,
  info: sheet(patch.name),
  fixes: blankFixes,
  typeOverrides: {},
  nameOverrides: {},
  mapping: {},
  valueFixes: { resolved: {}, cellEdits: {} },
  ...patch,
})
const quota = { rowsLeft: 2000, tablesLeft: 10 }
const upload = (ui: ReturnType<typeof render>) => fireEvent.change(ui.getByLabelText('Файл Excel или CSV'), { target: { files: [new File(['sample'], 'Товары.xlsx')] } })
beforeEach(() => {
  vi.resetAllMocks()
  mocks.inspect.mockResolvedValue({ ok: true, sheets: [sheet()], quota, fileIssues: [] })
  mocks.read.mockResolvedValue({ ok: true, sheets: [{ name: 'Товары', info: sheet(), grid }], quota, fileIssues: [] })
  mocks.quota.mockResolvedValue(quota)
  mocks.import.mockResolvedValue({ ok: true, tableId: 'tbl_imported', tableName: 'Товары', added: 2, repeat: false })
  mocks.create.mockResolvedValue({ ok: true, appId: 'app_imported' })
})
afterEach(cleanup)

/** The screen disables its actions while a transition is pending, so a control can render before it accepts clicks. */
async function clickWhenEnabled(ui: ReturnType<typeof render>, name: string) {
  await waitFor(() => expect((ui.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(false), { timeout: 10000 })
  fireEvent.click(ui.getByRole('button', { name }))
}

describe('name clash choice', () => {
  const existing = [{ id: 'tbl_existing', name: 'Товары', fields: [{ id: 'f_title', name: 'Товар', type: 'text' }] as unknown as Field[] }]

  it('blocks upload until a radio option is chosen, then shows the outcome', async () => {
    const ui = render(<ImportScreen tables={existing} />)
    upload(ui)
    await ui.findByRole('radio', { name: /Добавить строки в существующие/ })
    expect(await ui.findByText('Выберите, что делать с дубликатами')).toBeTruthy()
    expect((ui.getByRole('button', { name: 'Загрузить данные' }) as HTMLButtonElement).disabled).toBe(true)

    await waitFor(() => expect((ui.getByRole('radio', { name: /Добавить строки в существующие/ }) as HTMLInputElement).disabled).toBe(false))
    fireEvent.click(ui.getByRole('radio', { name: /Добавить строки в существующие/ }))
    await waitFor(() => expect((ui.getByRole('button', { name: 'Загрузить данные' }) as HTMLButtonElement).disabled).toBe(false))
    expect(ui.queryByText('Выберите, что делать с дубликатами')).toBeNull()
    expect(ui.getByText(/Строки запишутся в существующие таблицы «Товары»/)).toBeTruthy()
    expect((ui.getByRole('radio', { name: /Добавить строки в существующие/ }) as HTMLInputElement).checked).toBe(true)
  })

  it('shows the duplicate hint in the red tariff plaque only while the choice is open', async () => {
    const tight = { rowsLeft: 2000, tablesLeft: 0 }
    mocks.inspect.mockResolvedValue({ ok: true, sheets: [sheet()], quota: tight, fileIssues: [] })
    mocks.read.mockResolvedValue({ ok: true, sheets: [{ name: 'Товары', info: sheet(), grid }], quota: tight, fileIssues: [] })
    mocks.quota.mockResolvedValue(tight)
    const ui = render(<ImportScreen tables={existing} />)
    upload(ui)
    expect(await ui.findByText(/Новых таблиц 1, а в тарифе осталось 0\./)).toBeTruthy()
    fireEvent.click(ui.getByRole('radio', { name: /Добавить \(2\) к названию/ }))
    await waitFor(() => expect(ui.queryByText(/Для совпадающих названий выберите/)).toBeNull())
    expect(ui.getByText(/Новых таблиц 1, а в тарифе осталось 0\./)).toBeTruthy()
  })

  it('clears the tariff table limit when rows go into existing tables', async () => {
    const tight = { rowsLeft: 2000, tablesLeft: 0 }
    mocks.inspect.mockResolvedValue({ ok: true, sheets: [sheet()], quota: tight, fileIssues: [] })
    mocks.read.mockResolvedValue({ ok: true, sheets: [{ name: 'Товары', info: sheet(), grid }], quota: tight, fileIssues: [] })
    mocks.quota.mockResolvedValue(tight)
    const ui = render(<ImportScreen tables={existing} />)
    upload(ui)
    await ui.findByRole('radio', { name: /Добавить строки в существующие/ })
    expect(ui.getByText(/Новых таблиц 1, а в тарифе осталось 0\./)).toBeTruthy()
    expect(ui.getByText(/Для совпадающих названий выберите «Добавить строки в существующие»/)).toBeTruthy()

    fireEvent.click(ui.getByRole('radio', { name: /Добавить строки в существующие/ }))
    await waitFor(() => expect(ui.queryByText(/Новых таблиц 1, а в тарифе осталось 0\./)).toBeNull())
  })

  it('switches between options without stacking renames', async () => {
    const ui = render(<ImportScreen tables={existing} />)
    upload(ui)
    fireEvent.click(await ui.findByRole('radio', { name: /Добавить \(2\) к названию/ }))
    expect(await ui.findByText(/Листы станут новыми таблицами: «Товары \(2\)»/)).toBeTruthy()
    fireEvent.click(ui.getByRole('radio', { name: /Добавить строки в существующие/ }))
    await waitFor(() => expect(ui.getByText(/Строки запишутся в существующие таблицы «Товары»/)).toBeTruthy())
    expect(ui.queryByText(/Товары \(2\) \(2\)/)).toBeNull()
  })
})

describe('first import', () => {
  it('offers the automatic starter link after confirmed import without asking for the same tables again', async () => {
    const ui = render(<ImportScreen automaticApp />)
    upload(ui)
    await ui.findByRole('button', { name: 'Загрузить данные' }, { timeout: 10000 })
    await clickWhenEnabled(ui, 'Загрузить данные')
    const openApp = await ui.findByRole('link', { name: 'Открыть приложение' }, { timeout: 10000 })
    expect(openApp.getAttribute('href')).toMatch(/^\/import\/run_[a-z0-9]+\?table=tbl_imported$/)
    expect(mocks.push).not.toHaveBeenCalled()
    expect(mocks.create).not.toHaveBeenCalled()
    expect(ui.queryByRole('button', { name: 'Создать приложение' })).toBeNull()
  }, 20000)

  it('waits for a failed sheet to be retried and keeps the selected first section', async () => {
    mocks.inspect.mockResolvedValue({ ok: true, sheets: [sheet(), sheet('Архив')], quota, fileIssues: [] })
    mocks.read.mockResolvedValue({ ok: true, sheets: [{ name: 'Товары', info: sheet(), grid }, { name: 'Архив', info: sheet('Архив'), grid }], quota, fileIssues: [] })
    mocks.import.mockResolvedValueOnce({ ok: true, tableId: 'tbl_products', tableName: 'Товары', added: 2, repeat: false }).mockResolvedValueOnce({ ok: false, error: 'Соединение прервалось' }).mockResolvedValueOnce({ ok: true, tableId: 'tbl_archive', tableName: 'Архив', added: 2, repeat: true })
    const ui = render(<ImportScreen automaticApp />)
    upload(ui)
    fireEvent.click(await ui.findByRole('checkbox', { name: /Архив/ }))
    await clickWhenEnabled(ui, 'Проверить выбранные данные')
    await ui.findByRole('button', { name: 'Первым откроется раздел' }, { timeout: 10000 })
    await waitFor(() => {
      const trigger = ui.getByRole('button', { name: 'Первым откроется раздел' }) as HTMLButtonElement
      if (!ui.queryByRole('option', { name: 'Архив' }) && !trigger.disabled) fireEvent.click(trigger)
      expect(ui.getByRole('option', { name: 'Архив' })).toBeTruthy()
    }, { timeout: 10000 })
    fireEvent.click(ui.getByRole('option', { name: 'Архив' }))
    await clickWhenEnabled(ui, 'Загрузить 2 листа')
    const retry = await ui.findByRole('button', { name: 'Повторить загрузку: 1' }, { timeout: 10000 })
    expect(mocks.push).not.toHaveBeenCalled()
    expect(ui.queryByRole('button', { name: 'Создать приложение' })).toBeNull()
    await clickWhenEnabled(ui, 'Повторить загрузку: 1')
    const openApp = await ui.findByRole('link', { name: 'Открыть приложение' }, { timeout: 10000 })
    expect(openApp.getAttribute('href')).toMatch(/\?table=tbl_archive$/)
    expect(mocks.push).not.toHaveBeenCalled()
    expect(mocks.import).toHaveBeenCalledTimes(3)
    expect(mocks.import.mock.calls[1]![0].runId).toBe(mocks.import.mock.calls[2]![0].runId)
  }, 20000)

  it('previews a single visible sheet directly, keeps column controls optional and opens an app on the imported table', async () => {
    const ui = render(<ImportScreen />)
    upload(ui)
    const preview = await ui.findByRole('table', { name: 'Предпросмотр данных' })
    expect(ui.queryByText('В книге один лист')).toBeNull()
    expect(within(preview).queryByRole('combobox')).toBeNull()
    expect(within(preview).getByDisplayValue('Ежедневник А5')).toBeTruthy()
    expect(mocks.import).not.toHaveBeenCalled()
    const columns = ui.getByRole('button', { name: 'Настроить колонки' }) as HTMLButtonElement
    await waitFor(() => expect(columns.disabled).toBe(false))
    fireEvent.click(columns)
    fireEvent.change(within(preview).getByRole('textbox', { name: 'Название колонки 3' }), { target: { value: 'Цена, ₽' } })
    fireEvent.click(ui.getByRole('button', { name: 'Завершить настройку колонок' }))
    expect(within(preview).getByText('Цена, ₽')).toBeTruthy()
    await clickWhenEnabled(ui, 'Загрузить данные')
    const create = await ui.findByRole('button', { name: 'Создать приложение' })
    expect(mocks.import.mock.calls[0]![0].fields.some((field: { name: string }) => field.name === 'Цена, ₽')).toBe(true)
    expect((await ui.findByRole('link', { name: 'Открыть таблицу «Товары»' })).getAttribute('href')).toBe('/t/tbl_imported')
    expect(ui.queryByRole('link', { name: /Продолжить подготовку/ })).toBeNull()
    fireEvent.click(create)
    await waitFor(() => expect(mocks.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tableIds: ['tbl_imported'], name: 'Товары' })))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/apps/app_imported'))
  })

  it.each(['hidden', 'multiple'])('still asks which sheets to use for a %s workbook', async kind => {
    mocks.inspect.mockResolvedValue({ ok: true, sheets: kind === 'hidden' ? [sheet('Товары', true)] : [sheet(), sheet('Архив')], quota, fileIssues: [] })
    const ui = render(<ImportScreen />)
    upload(ui)
    const choice = await ui.findByRole('checkbox', { name: /Товары/ }, { timeout: 10000 })
    await waitFor(() => expect(ui.getByRole('button', { name: kind === 'hidden' ? 'Выберите лист' : 'Проверить выбранные данные' })).toBeTruthy(), { timeout: 10000 })
    expect(mocks.read).not.toHaveBeenCalled()
    expect(choice.getAttribute('aria-checked')).toBe(String(kind !== 'hidden'))
    if (kind === 'hidden') fireEvent.click(choice)
    // Under CI load the transition can still be pending when the label appears.
    await clickWhenEnabled(ui, 'Проверить выбранные данные')
    await ui.findByRole('table', { name: 'Предпросмотр данных' }, { timeout: 10000 })
    expect(mocks.read.mock.calls[0]![0].get('sheets')).toBe('["Товары"]')
  }, 20000)

  it('keeps the import run key when retrying a lost response and does not offer an app before confirmed success', async () => {
    mocks.import.mockRejectedValueOnce(new Error('connection lost')).mockResolvedValueOnce({ ok: true, tableId: 'tbl_imported', tableName: 'Товары', added: 2, repeat: true })
    const ui = render(<ImportScreen />)
    upload(ui)
    await ui.findByRole('button', { name: 'Загрузить данные' })
    await clickWhenEnabled(ui, 'Загрузить данные')
    const retry = await ui.findByRole('button', { name: 'Повторить загрузку: 1' })
    expect(ui.queryByRole('button', { name: 'Создать приложение' })).toBeNull()
    await clickWhenEnabled(ui, 'Повторить загрузку: 1')
    await ui.findByRole('button', { name: 'Создать приложение' })
    expect(mocks.import).toHaveBeenCalledTimes(2)
    expect(mocks.import.mock.calls[0]![0].runId).toBe(mocks.import.mock.calls[1]![0].runId)
  })

  it('reports an inspection failure in place and allows selecting the file again', async () => {
    mocks.inspect.mockRejectedValueOnce(new Error('offline'))
    const ui = render(<ImportScreen />)
    upload(ui)
    const alert = await ui.findByRole('alert')
    expect(alert.textContent).toContain('Не удалось прочитать файл')
    expect(alert.textContent).toContain('Товары.xlsx')
    expect(ui.getByRole('button', { name: 'Выбрать другой файл' })).toBeTruthy()
    fireEvent.click(ui.getByRole('button', { name: 'Выбрать другой файл' }))
    // Скрытый input снова принимает файл.
    upload(ui)
    await ui.findByRole('table', { name: 'Предпросмотр данных' })
    expect(mocks.inspect).toHaveBeenCalledTimes(2)
  })
})

describe('continue from saved data', () => {
  it('keeps the imported result in place while an app is being prepared', async () => {
    let finish!: (value: unknown) => void
    mocks.create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const setup = setupOf({ name: 'Товары', destination: { kind: 'new', name: 'Товары' }, outcome: { status: 'done', tableId: 'tbl_imported', added: 2, text: 'Добавлено 2 строки' } })
    const more = vi.fn()
    const ui = render(<Results setups={[setup]} busy={false} more={1} onMore={more} onRetry={() => {}} onReset={() => {}} />)
    fireEvent.click(ui.getByRole('button', { name: 'Создать приложение' }))
    const next = ui.getByRole('button', { name: 'Загрузить ещё 1 лист' }) as HTMLButtonElement
    expect(next.disabled).toBe(true)
    fireEvent.click(next)
    expect(more).not.toHaveBeenCalled()
    finish({ ok: false, error: 'Повторите подготовку' })
    await ui.findByRole('alert')
    expect(next.disabled).toBe(false)
  })
  it('creates one draft after a double click and keeps the selected source after a rejection', async () => {
    let finish!: (value: unknown) => void
    mocks.create.mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
    const ui = render(<PrepareApp tables={[{ id: 'first', name: 'Клиенты' }, { id: 'second', name: 'Товары' }]} />)
    fireEvent.click(ui.getByRole('checkbox', { name: 'Клиенты' }))
    const create = ui.getByRole('button', { name: 'Создать приложение' })
    fireEvent.click(create); fireEvent.click(create)
    expect(mocks.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ tableIds: ['second'], name: 'Моё приложение', purpose: 'business' }))
    finish({ ok: false, error: 'Не удалось подготовить' })
    await ui.findByRole('alert')
    expect(ui.getByRole('checkbox', { name: 'Товары' }).getAttribute('aria-checked')).toBe('true')
    expect(ui.getByRole('checkbox', { name: 'Клиенты' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(ui.getByRole('button', { name: 'Создать приложение' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/apps/app_imported'))
  })

  it('includes all selected sheets in one private draft and reuses its request after a lost response', async () => {
    mocks.create.mockRejectedValueOnce(new Error('lost response'))
    const ui = render(<PrepareApp tables={[{ id: 'expenses', name: 'Расходы' }, { id: 'projects', name: 'Проекты' }]} />)
    fireEvent.change(ui.getByRole('textbox', { name: 'Название приложения' }), { target: { value: 'Мои дела' } })
    fireEvent.click(ui.getByRole('radio', { name: 'Только для меня' }))
    fireEvent.click(ui.getByRole('button', { name: 'Создать приложение' }))
    await ui.findByRole('alert')
    fireEvent.click(ui.getByRole('button', { name: 'Создать приложение' }))
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/apps/app_imported'))
    expect(mocks.create.mock.calls[0]![0]).toEqual(mocks.create.mock.calls[1]![0])
    expect(mocks.create.mock.calls[0]![0]).toMatchObject({ tableIds: ['expenses', 'projects'], name: 'Мои дела', purpose: 'personal' })
  })

  it('returns to the existing app after importing from its setup and opens the data editor directly', () => {
    const setup = setupOf({ name: 'Товары', destination: { kind: 'existing', tableId: 'tbl_existing' }, outcome: { status: 'done', tableId: 'tbl_existing', added: 2, text: 'Добавлено 2 строки' } })
    const ui = render(<Results setups={[setup]} busy={false} more={0} onMore={() => {}} onRetry={() => {}} onReset={() => {}} returnAppId="existing-app" />)
    expect(ui.getByRole('link', { name: 'Вернуться к настройке приложения' }).getAttribute('href')).toBe('/setup?app=existing-app&step=data')
    expect(ui.getByRole('link', { name: 'Открыть таблицу «Товары»' }).getAttribute('href')).toBe('/t/tbl_existing')
    expect(ui.queryByRole('button', { name: 'Создать приложение' })).toBeNull()
    expect(mocks.create).not.toHaveBeenCalled()
  })
})

describe('проблемы листов', () => {
  it('автоисправление снимает ошибки вычисления и называет, сколько решено', async () => {
    const errored = {
      ...sheet('Ошибки'),
      notes: [{ kind: 'errors', count: 1, cells: ['B2: #DIV/0!'] }],
      errorCells: [{ address: 'B2', error: '#DIV/0!', formula: 'A1/0', row: 2, col: 2 }],
    }
    mocks.inspect.mockResolvedValue({ ok: true, sheets: [sheet(), errored], quota, fileIssues: [] })
    const ui = render(<ImportScreen />)
    upload(ui)
    const autofix = await ui.findByRole('button', { name: 'Исправить автоматически' }, { timeout: 10000 })
    expect(ui.getByText('Найдено 1 проблема в 1 листе')).toBeTruthy()
    fireEvent.click(ui.getByRole('checkbox', { name: 'Ошибки' }))
    expect(ui.getByText('Осталась 1 нерешённая проблема — импортируется как есть')).toBeTruthy()
    await waitFor(() => expect((autofix as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(autofix)
    await ui.findByText('Исправлено 1 из 1', {}, { timeout: 10000 })
    expect(ui.queryByText(/Осталась/)).toBeNull()
    expect(ui.getByText('Исправлено')).toBeTruthy()
  }, 20000)
})

describe('проверка значений', () => {
  const dirty = [
    ['Товар', 'Телефон'],
    [' Ежедневник ', '+7 999 123-45-67'],
    ['Блокнот', '8 (999) 765-43-21'],
    ['Папка', 'нет данных'],
    ['Тетрадь', '+7 912 000-11-22'],
    ['Скотч', '+79990001122'],
  ]
  const withGrid = (rows: string[][]) => mocks.read.mockResolvedValue({ ok: true, sheets: [{ name: 'Товары', info: sheet(), grid: rows }], quota, fileIssues: [] })

  it('после массового исправления тост называет число значений и отменяет его', async () => {
    withGrid([['Товар', 'Цена'], [' Ежедневник ', '1200'], ['Блокнот', '680']])
    const ui = render(<ImportScreen />)
    upload(ui)
    const autofix = await ui.findByRole('button', { name: 'Исправить автоматически' }, { timeout: 10000 })
    await waitFor(() => expect((autofix as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(autofix)
    expect(await ui.findByText('Исправлено 1 значение')).toBeTruthy()
    fireEvent.click(ui.getByRole('button', { name: 'Отменить' }))
    expect(await ui.findByRole('button', { name: 'Исправить автоматически' })).toBeTruthy()
    expect(ui.getByText('Осталось 1 проблема')).toBeTruthy()
  }, 20000)

  it('предлагает тип колонки и отмечает решение в панели', async () => {
    withGrid(dirty)
    const ui = render(<ImportScreen />)
    upload(ui)
    await ui.findByRole('button', { name: 'Сделать телефонами' }, { timeout: 10000 })
    expect(ui.getByText(/В колонке «Телефон» 4 значения из 5 похожи на телефоны/)).toBeTruthy()
    expect(ui.getByRole('button', { name: 'Оставить текстом' })).toBeTruthy()
    expect(ui.getAllByRole('button', { name: 'Показать в таблице' }).length).toBeGreaterThan(0)
    await clickWhenEnabled(ui, 'Сделать телефонами')
    await waitFor(() => expect(ui.getAllByText(/Колонка «Телефон» — телефоны/).length).toBeGreaterThan(0))
    expect(ui.getAllByText(/исправлено/).length).toBeGreaterThan(0)
    expect(ui.getByRole('button', { name: 'Отменить' })).toBeTruthy()
    expect(ui.queryByRole('button', { name: 'Сделать телефонами' })).toBeNull()
  }, 20000)

  it('фильтр «только строки с проблемами» оставляет строки с открытыми проблемами', async () => {
    withGrid(dirty)
    const ui = render(<ImportScreen />)
    upload(ui)
    const table = await ui.findByRole('table', { name: 'Предпросмотр данных' }, { timeout: 10000 })
    const before = within(table).getAllByRole('row').length
    const toggle = ui.getByRole('switch', { name: /Только строки с проблемами/ })
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    expect(within(table).getAllByRole('row').length).toBeLessThan(before)
  }, 20000)
})

describe('moreProblemsLabel', () => {
  it('склоняет «Ещё N» по падежам', () => {
    expect(moreProblemsLabel(1)).toBe('Ещё 1 проблема')
    expect(moreProblemsLabel(2)).toBe('Ещё 2 проблемы')
    expect(moreProblemsLabel(5)).toBe('Ещё 5 проблем')
    expect(moreProblemsLabel(11)).toBe('Ещё 11 проблем')
  })
})
