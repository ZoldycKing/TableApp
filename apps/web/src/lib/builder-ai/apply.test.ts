import { describe, expect, it } from 'vitest'
import { appV2Schema, type AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { applyBuilderAiProposal, collectBuilderAiFields } from './apply'
import { newBuilderV2App } from '@/lib/builder-v2'

const tables: BuilderV2Table[] = [{
  id: 'tbl_clients',
  name: 'Клиенты',
  primaryFieldId: 'fld_name',
  fields: [
    { id: 'fld_name', name: 'Имя', type: 'text' },
    { id: 'fld_mail', name: 'Почта', type: 'email' },
  ],
  views: [],
}]

const tablesWithPhone: BuilderV2Table[] = [{
  ...tables[0]!,
  fields: [
    ...tables[0]!.fields,
    { id: 'fld_phone', name: 'Телефон', type: 'phone' },
  ],
}]

function blankApp(): AppV2 {
  const app = newBuilderV2App({
    id: 'app_testbuilderai01',
    workspaceId: 'wsp_testbuilderai01',
    name: 'Черновик',
    slug: 'ai-draft',
    email: 'owner@example.com',
  })
  const parsed = appV2Schema.parse(app)
  return parsed
}

describe('applyBuilderAiProposal', () => {
  it('собирает поля до применения', () => {
    const fields = collectBuilderAiFields({
      kind: 'change',
      summary: 'Телефон',
      operations: [{ op: 'add_field', tableId: 'tbl_clients', fieldName: 'Телефон', fieldType: 'phone' }],
    }, tables)
    expect(fields).toEqual([{ tableId: 'tbl_clients', fieldName: 'Телефон', fieldType: 'phone' }])
  })

  it('добавляет экран со списком и формой', () => {
    const app = blankApp()
    const result = applyBuilderAiProposal(app, tablesWithPhone, {
      kind: 'change',
      summary: 'Клиенты',
      operations: [
        { op: 'add_collection', tableId: 'tbl_clients', newScreenName: 'Клиенты' },
        { op: 'add_form', tableId: 'tbl_clients', screenName: 'Клиенты' },
      ],
    })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.app.screens.some(screen => screen.name === 'Клиенты')).toBe(true)
    const collection = result.app.nodes.find(node => node.type === 'collection')
    expect(collection?.type).toBe('collection')
    if (collection?.type === 'collection') {
      expect(collection.subtitleFieldId).toBe('fld_phone')
    }
    expect(result.app.nodes.some(node => node.type === 'form')).toBe(true)
  })

  it('переименовывает приложение', () => {
    const app = blankApp()
    const result = applyBuilderAiProposal(app, tables, {
      kind: 'change',
      summary: 'Имя',
      operations: [{ op: 'rename_app', name: 'Запись к мастеру' }],
    })
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.app.name).toBe('Запись к мастеру')
  })
})
