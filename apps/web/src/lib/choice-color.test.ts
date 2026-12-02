import { describe, expect, it } from 'vitest'
import { displayChoiceColor } from './choice-color'

describe('displayChoiceColor', () => {
  it('neutralizes red «Новая»', () => {
    expect(displayChoiceColor('Новая', 'red')).toBe('gray')
    expect(displayChoiceColor('New', 'rose')).toBe('gray')
  })

  it('keeps red for cancelled/overdue labels', () => {
    expect(displayChoiceColor('Отменена', 'red')).toBe('red')
    expect(displayChoiceColor('Просрочено', 'red')).toBe('red')
  })

  it('keeps non-red colors for «Новая»', () => {
    expect(displayChoiceColor('Новая', 'gray')).toBe('gray')
    expect(displayChoiceColor('Новая', 'blue')).toBe('blue')
  })
})
