/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest'
import {
  insertPayTitleToken,
  parsePayDescription,
  payDescriptionHasTitle,
  PAY_TITLE_TOKEN,
  serializePayDescription,
} from './pay-description'

describe('pay description template', () => {
  it('parses text around the title token', () => {
    expect(parsePayDescription(`Оплата «${PAY_TITLE_TOKEN}»`)).toEqual([
      { type: 'text', text: 'Оплата «' },
      { type: 'title' },
      { type: 'text', text: '»' },
    ])
  })

  it('treats plain text as a single segment', () => {
    expect(parsePayDescription('Предоплата')).toEqual([{ type: 'text', text: 'Предоплата' }])
    expect(payDescriptionHasTitle('Предоплата')).toBe(false)
  })

  it('inserts the title token once', () => {
    expect(insertPayTitleToken('Оплата «')).toBe(`Оплата «${PAY_TITLE_TOKEN}`)
    expect(insertPayTitleToken(`Оплата «${PAY_TITLE_TOKEN}»`)).toBe(`Оплата «${PAY_TITLE_TOKEN}»`)
  })

  it('serializes a contenteditable tree back to the template', () => {
    const root = document.createElement('div')
    root.append(document.createTextNode('Оплата «'))
    const chip = document.createElement('span')
    chip.dataset.token = 'title'
    chip.textContent = 'Название записи'
    root.append(chip)
    root.append(document.createTextNode('»'))
    expect(serializePayDescription(root)).toBe(`Оплата «${PAY_TITLE_TOKEN}»`)
  })
})
