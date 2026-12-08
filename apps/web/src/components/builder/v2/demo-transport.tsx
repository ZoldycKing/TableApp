'use client'
import type { AppV2, AppV2Actor, AppV2Record } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import type { BuilderV2DataPage, BuilderV2DataRecord, BuilderV2DataRequest } from '@/lib/builder-v2-data-types'
import type { PublishedV2Transport } from './published-context'

function asDataRecord(row: AppV2Record): BuilderV2DataRecord {
  return { ...row, display: {} }
}

/** Local published transport so gallery demos can use `live` without hitting the DB. */
export function demoPublishedTransport(options: {
  app: AppV2
  actor: AppV2Actor
  tables: readonly BuilderV2Table[]
  rows: () => readonly AppV2Record[]
  navigate: (screenId: string, recordId?: string) => void
}): PublishedV2Transport {
  const { app, actor, tables, rows, navigate } = options
  return {
    slug: app.slug,
    revision: 'demo',
    actor,
    demoBundle: { tables, rows },
    navigate,
    back: id => navigate(id),
    refresh: () => {},
    tableName: id => tables.find(table => table.id === id)?.name ?? '',
    buttonState: () => undefined,
    readData: async request => ({ ok: true, page: demoDataPage(app, tables, rows(), request) }),
    readRecord: async request => {
      const row = rows().find(item => item.id === request.recordId)
      if (!row) return { ok: false, error: 'Запись недоступна.' }
      return { ok: true, record: asDataRecord(row), title: 'Запись' }
    },
    inspectForm: async () => ({ ok: false, error: 'Демо' }),
    submitForm: async () => ({ ok: false, error: 'Демо' }),
    inspectButton: async () => ({ ok: false, error: 'Демо' }),
    submitButton: async () => ({ ok: false, error: 'Демо' }),
    inspectDelete: async () => ({ ok: false, error: 'Демо' }),
    submitDelete: async () => ({ ok: false, error: 'Демо' }),
  }
}

function demoDataPage(
  app: AppV2,
  tables: readonly BuilderV2Table[],
  allRows: readonly AppV2Record[],
  request: BuilderV2DataRequest,
): BuilderV2DataPage {
  const node = app.nodes.find(item => item.id === request.nodeId)
  const source = node && 'sourceId' in node ? app.sources.find(item => item.id === node.sourceId) : undefined
  if (!node || !source) return { kind: 'collection', rows: [], value: null, total: 0, next: null }
  let items = allRows.filter(row => row.tableId === source.tableId)
  if (request.search?.trim() && source.searchFieldIds[0]) {
    const needle = request.search.trim().toLowerCase()
    const fieldId = source.searchFieldIds[0]
    items = items.filter(row => String(row.values[fieldId] ?? '').toLowerCase().includes(needle))
  }
  const records = items.map(asDataRecord)
  if (node.type === 'metric') {
    const numbers = items.map(row => row.values[node.fieldId ?? '']).filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    const sum = numbers.reduce((total, value) => total + value, 0)
    const value = node.operation === 'count' ? items.length
      : node.operation === 'sum' ? sum
      : !numbers.length ? null
      : node.operation === 'avg' ? sum / numbers.length
      : node.operation === 'min' ? Math.min(...numbers)
      : Math.max(...numbers)
    return { kind: 'metric', rows: records, value, total: items.length, next: null }
  }
  if (node.type === 'collection' && node.layout === 'kanban' && node.groupFieldId) {
    const field = tables.flatMap(table => table.fields).find(item => item.id === node.groupFieldId)
    const choices = field?.choices ?? []
    const choiceKeys = new Set(choices.map(choice => choice.id))
    const definitions = [
      ...choices.map(choice => ({ key: `c:${choice.id}`, name: choice.name })),
      { key: 'empty', name: 'Без статуса' },
      { key: 'other', name: 'Другой статус' },
    ]
    const columns = definitions.map(definition => {
      const columnRows = items.filter(row => {
        const value = row.values[node.groupFieldId!]
        const key = value === null || value === undefined || value === '' ? 'empty'
          : choiceKeys.has(String(value)) ? `c:${String(value)}` : 'other'
        return key === definition.key
      }).map(asDataRecord)
      return { key: definition.key, name: definition.name, total: columnRows.length, rows: columnRows, next: null }
    }).filter(column => column.key !== 'other' || column.total > 0)
    return {
      kind: 'collection',
      rows: columns.flatMap(column => column.rows),
      value: null,
      total: items.length,
      next: null,
      board: { columns },
    }
  }
  return { kind: 'collection', rows: records, value: null, total: items.length, next: null }
}
