import { describe, expect, it } from 'vitest'
import { planGuestAiReply, suggestGuestScreenName } from './plan'

describe('planGuestAiReply', () => {
  it('предлагает конкретный экран по колонкам, не build_starter', () => {
    const reply = planGuestAiReply({
      text: 'Собери учёт заявок из этой таблицы для команды',
      preview: {
        sheetName: 'leads',
        columns: ['Клиент', 'Статус'],
        sampleRows: [['Аня', 'Новая']],
        rowCount: 2,
      },
    })
    expect(reply.message).toMatch(/2 строк/)
    expect(reply.message).toMatch(/Клиент/)
    expect(reply.message).toMatch(/Статус/)
    expect(reply.message).not.toMatch(/тестового режима|Подключите встроенную/)
    expect(reply.proposal?.kind).toBe('change')
    if (reply.proposal?.kind !== 'change') return
    expect(reply.proposal.operations.some(op => op.op === 'build_starter')).toBe(false)
    expect(reply.proposal.operations.some(op => op.op === 'add_collection')).toBe(true)
    expect(reply.proposal.operations.some(op => op.op === 'add_form')).toBe(true)
    expect(reply.proposal.summary).toMatch(/Экран «Заявки»/)
  })

  it('подставляет реальный tableId после claim', () => {
    const reply = planGuestAiReply({
      text: 'заявки',
      preview: null,
      table: {
        id: 'tbl_real',
        name: 'leads',
        fields: [
          { id: 'fld_1', name: 'Клиент', type: 'text' },
          { id: 'fld_2', name: 'Статус', type: 'text' },
        ],
      },
    })
    if (reply.proposal?.kind !== 'change') throw new Error('expected change')
    const collection = reply.proposal.operations.find(op => op.op === 'add_collection')
    expect(collection).toMatchObject({ tableId: 'tbl_real', newScreenName: 'Заявки' })
  })
})

describe('suggestGuestScreenName', () => {
  it('даёт русское имя по смыслу запроса', () => {
    expect(suggestGuestScreenName('учёт заявок', 'leads')).toBe('Заявки')
    expect(suggestGuestScreenName('список', 'Клиенты')).toBe('Клиенты')
  })
})
