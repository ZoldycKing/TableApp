// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaultViewConfig, type View } from '@tableapp/schema'
import { SaveAsViewLink, ViewTabs } from './view-tabs'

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
  it('hides the tab strip while only the implicit Все view exists', () => {
    const views = [view({ id: 'v1', name: 'Все заявки' })]
    render(
      <ViewTabs
        views={views}
        activeView={views[0]!}
        dirty
        onSelectView={vi.fn()}
        onSaveCurrent={vi.fn()}
        onReset={vi.fn()}
        onSaveAs={vi.fn()}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    expect(screen.queryByRole('tablist', { name: 'Виды' })).toBeNull()
  })

  it('shows Все + custom tabs after a saved view and opens save-as from +', () => {
    const onSaveAs = vi.fn()
    const views = [
      view({ id: 'v1', name: 'Все заявки', position: 'a0' }),
      view({ id: 'v2', name: 'Срочные', position: 'a1' }),
    ]
    render(
      <ViewTabs
        views={views}
        activeView={views[1]!}
        dirty
        onSelectView={vi.fn()}
        onSaveCurrent={vi.fn()}
        onReset={vi.fn()}
        onSaveAs={onSaveAs}
        onRename={vi.fn()}
        onDelete={vi.fn()}
      />,
    )
    expect(screen.getByRole('tab', { name: /^Все/ })).toBeTruthy()
    expect(screen.getByRole('tab', { name: /Срочные/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить текущий вид' }))
    expect(screen.getByRole('heading', { name: 'Сохранить текущий вид' })).toBeTruthy()
  })

  it('blocks delete menu on the default Все tab', () => {
    const onDelete = vi.fn()
    const views = [
      view({ id: 'v1', name: 'Все заявки', position: 'a0' }),
      view({ id: 'v2', name: 'Срочные', position: 'a1' }),
    ]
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
    expect(screen.queryByRole('button', { name: /Меню вида «Все»/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /Меню вида «Срочные»/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Удалить' }))
    expect(onDelete).toHaveBeenCalledWith('v2')
  })

  it('opens save-as from the quiet toolbar link', () => {
    const onSaveAs = vi.fn()
    render(<SaveAsViewLink onSaveAs={onSaveAs} />)
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить как вид' }))
    fireEvent.change(screen.getByLabelText('Название вида'), { target: { value: 'Срочные' } })
    fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
    expect(onSaveAs).toHaveBeenCalledWith('Срочные')
  })
})
