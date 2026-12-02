// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultViewConfig, type View } from '@tableapp/schema'
import { ViewTabs } from './view-tabs'

afterEach(() => cleanup())

const view = (partial: Partial<View> & Pick<View, 'id' | 'name'>): View => ({
  tableId: 't',
  type: 'grid',
  position: 'a1',
  systemKey: null,
  config: defaultViewConfig('grid', 'f'),
  ...partial,
}) as View

describe('ViewTabs', () => {
  it('shows dirty save/reset next to tabs and opens save-as modal', () => {
    const onSave = vi.fn()
    const onReset = vi.fn()
    const onSaveAs = vi.fn()
    const views = [
      view({ id: 'v1', name: 'Все', systemKey: 'all' }),
      view({ id: 'v2', name: 'Мои', systemKey: 'mine' }),
    ]
    render(
      <ViewTabs
        views={views}
        activeView={views[0]!}
        dirty
        onSelectView={vi.fn()}
        onSaveCurrent={onSave}
        onReset={onReset}
        onSaveAs={onSaveAs}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    expect(screen.getByRole('tab', { name: /Все/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Меню вида «Все»/ })).toBeNull()
    const scroller = screen.getByRole('tablist')
    expect(scroller.textContent).toMatch(/Сохранить.*Сбросить/)
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }))
    expect(onReset).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить текущий вид' }))
    expect(screen.getByRole('heading', { name: 'Сохранить текущий вид' })).toBeTruthy()
  })

  it('hides menu for system views and shows it for custom active tabs', () => {
    const onDelete = vi.fn()
    const onRename = vi.fn()
    const views = [
      view({ id: 'v1', name: 'Все', systemKey: 'all' }),
      view({ id: 'v2', name: 'Срочные', systemKey: null }),
    ]
    const { rerender } = render(
      <ViewTabs
        views={views}
        activeView={views[0]!}
        dirty={false}
        onSelectView={vi.fn()}
        onSaveCurrent={vi.fn()}
        onReset={vi.fn()}
        onSaveAs={vi.fn()}
        onRename={onRename}
        onDelete={onDelete}
      />,
    )
    expect(screen.queryByRole('button', { name: /Меню вида «Все»/ })).toBeNull()

    rerender(
      <ViewTabs
        views={views}
        activeView={views[1]!}
        dirty={false}
        onSelectView={vi.fn()}
        onSaveCurrent={vi.fn()}
        onReset={vi.fn()}
        onSaveAs={vi.fn()}
        onRename={onRename}
        onDelete={onDelete}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Меню вида «Срочные»/ }))
    expect(screen.getByRole('menuitem', { name: 'Удалить' })).toBeTruthy()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить' }))
    expect(onDelete).toHaveBeenCalledWith('v2')
  })
})
