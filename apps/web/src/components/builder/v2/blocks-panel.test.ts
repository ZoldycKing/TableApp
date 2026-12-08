import { describe, expect, it } from 'vitest'
import { appV2Fixture } from './fixture.test-utils'
import {
  blockLabel,
  FLOWER_TODAY_TEMPLATE_BLOCKS,
  hideBlock,
  isBlockHidden,
  isFlowerTodayScreen,
  placeNodeAfter,
  reorderScreenRoots,
  screenBlockIds,
  showBlock,
} from './blocks-panel'
import { addNode, NODE_KINDS } from './model'
import { fixtureTables } from './fixture.test-utils'

describe('blocks panel helpers', () => {
  it('lists flower Сегодня template sections when the screen is the today template', () => {
    expect(isFlowerTodayScreen({ flower: { todayScreenId: 'home' } } as never, 'home')).toBe(true)
    expect(isFlowerTodayScreen({ flower: { todayScreenId: 'other' } } as never, 'home')).toBe(false)
    expect(isFlowerTodayScreen({} as never, 'home')).toBe(false)
    expect(FLOWER_TODAY_TEMPLATE_BLOCKS.map(block => block.name)).toEqual([
      'Показатели',
      'Собрать в ближайшие 2 часа',
      'Доставки по часам',
      'Скоро продать',
    ])
    expect(NODE_KINDS.text[2]).toBe('alignLeft')
    expect(NODE_KINDS.heading[2]).toBe('text')
  })

  it('prefers the block name over the type for preview pills', () => {
    const app = appV2Fixture()
    const collection = app.nodes.find(node => node.type === 'collection')!
    expect(blockLabel(collection)).toBe(collection.name.trim() || NODE_KINDS.collection[0])
    expect(blockLabel({ ...collection, name: 'Товары' })).toBe('Товары')
    expect(blockLabel({ ...collection, name: '   ' })).toBe(NODE_KINDS.collection[0])
    const button = app.nodes.find(node => node.type === 'button')
    if (button?.type === 'button') {
      expect(blockLabel({ ...button, label: 'Сохранить', name: 'Кнопка' })).toBe('Сохранить')
    }
  })

  it('hides and shows a block via the always-false visibleWhen marker', () => {
    const app = appV2Fixture()
    const node = app.nodes.find(item => item.id === 'welcome')!
    expect(isBlockHidden(node)).toBe(false)
    const hidden = hideBlock(node)
    expect(isBlockHidden(hidden)).toBe(true)
    expect(isBlockHidden(showBlock(hidden))).toBe(false)
  })

  it('reorders screen roots without inventing ids', () => {
    const app = appV2Fixture()
    const ids = [...screenBlockIds(app, 'home')]
    expect(ids.length).toBeGreaterThan(2)
    const reversed = [...ids].reverse()
    const next = reorderScreenRoots(app, 'home', reversed)
    expect(screenBlockIds(next, 'home')).toEqual(reversed)
    expect(reorderScreenRoots(app, 'home', [...ids.slice(1)])).toBe(app)
  })

  it('places a newly added block after the selected sibling', () => {
    const app = appV2Fixture()
    const roots = screenBlockIds(app, 'home')
    const afterId = roots[0]!
    const added = addNode(app, 'home', 'text', fixtureTables, null, '')
    expect(screenBlockIds(added.app, 'home').at(-1)).toBe(added.id)
    const placed = placeNodeAfter(added.app, 'home', added.id, afterId)
    const nextRoots = screenBlockIds(placed, 'home')
    expect(nextRoots[nextRoots.indexOf(afterId)! + 1]).toBe(added.id)
    expect(NODE_KINDS.text[0]).toBe('Текст')
  })
})
