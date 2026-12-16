import { describe, expect, it } from 'vitest'
import { builderAiChangeLines } from './change-lines'

describe('builderAiChangeLines', () => {
  it('собирает список изменений без капса', () => {
    const lines = builderAiChangeLines({
      kind: 'change',
      summary: 'Клиенты',
      operations: [
        { op: 'add_collection', tableId: 'tbl_1', tableName: 'Заявки', newScreenName: 'Клиенты' },
        { op: 'add_form', tableId: 'tbl_1', tableName: 'Заявки', screenName: 'Клиенты' },
      ],
    })
    expect(lines).toEqual([
      '+ Экран «Клиенты»',
      '+ Список по таблице «Заявки»',
      '+ Форма новой записи',
    ])
  })
})
