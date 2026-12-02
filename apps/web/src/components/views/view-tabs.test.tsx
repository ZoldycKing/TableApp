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
  it('shows dirty save/reset and opens save-as modal', () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSave).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }))
    expect(onReset).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить текущий вид' }))
    expect(screen.getByRole('heading', { name: 'Сохранить текущий вид' })).toBeTruthy()
  })

  it('hides delete for system views', () => {
    const onDelete = vi.fn()
    const views = [view({ id: 'v1', name: 'Все', systemKey: 'all' })]
    render(
      <ViewTabs
        views={views}
        activeView={views[0]!}
        dirty={false}
        onSelectView={vi.fn()}
        onSaveCurrent={vi.fn()}
        onReset={vi.fn()}
        onSaveAs={vi.fn()}
        onRename={vi.fn()}
        onDelete={onDelete}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /Меню вида/ }))
    expect(screen.queryByRole('menuitem', { name: 'Удалить' })).toBeNull()
  })
})
