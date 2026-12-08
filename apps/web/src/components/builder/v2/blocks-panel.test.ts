import { describe, expect, it } from 'vitest'
import { appV2Fixture } from './fixture.test-utils'
import {
  hideBlock,
  isBlockHidden,
  placeNodeAfter,
  reorderScreenRoots,
  screenBlockIds,
  showBlock,
} from './blocks-panel'
import { addNode, NODE_KINDS } from './model'
import { fixtureTables } from './fixture.test-utils'

describe('blocks panel helpers', () => {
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
