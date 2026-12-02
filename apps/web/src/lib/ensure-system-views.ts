import { db, views as viewsTable } from '@tableapp/db'
import type { Field, View } from '@tableapp/schema'
import {
  desiredSystemKeys,
  normalizeView,
  planSystemViewInserts,
  systemViewConfig,
  systemViewName,
} from '@tableapp/schema'
import { and, asc, eq, isNull } from 'drizzle-orm'

/**
 * Ensures built-in tabs exist for a table. Safe to call on every load —
 * inserts/promotes only when missing. Returns normalized views sorted by position.
 */
export async function ensureSystemViews(tableId: string, fields: readonly Field[]): Promise<View[]> {
  const rows = await db
    .select()
    .from(viewsTable)
    .where(eq(viewsTable.tableId, tableId))
    .orderBy(asc(viewsTable.position))

  let views = rows.map(row => normalizeView({
    id: row.id,
    tableId: row.tableId,
    name: row.name,
    type: row.type,
    config: row.config,
    position: row.position,
    systemKey: row.systemKey,
  }))

  const keys = desiredSystemKeys(fields)
  const have = new Set(views.map(view => view.systemKey).filter(Boolean))

  // Promote the first grid view to «Все» when nothing is marked yet.
  if (!have.has('all') && keys.includes('all')) {
    const candidate = views.find(view => view.type === 'grid' && !view.systemKey)
    if (candidate) {
      await db.update(viewsTable).set({
        systemKey: 'all',
        name: systemViewName('all'),
        updatedAt: new Date(),
      }).where(and(eq(viewsTable.id, candidate.id), eq(viewsTable.tableId, tableId), isNull(viewsTable.systemKey)))
      have.add('all')
      views = views.map(view =>
        view.id === candidate.id
          ? { ...view, systemKey: 'all' as const, name: systemViewName('all') }
          : view,
      )
    }
  }

  const inserts = planSystemViewInserts(tableId, fields, views).filter(item => keys.includes(item.systemKey) && !have.has(item.systemKey))
  if (inserts.length) {
    await db.insert(viewsTable).values(inserts.map(item => ({
      id: item.id,
      tableId: item.tableId,
      name: item.name,
      type: item.type,
      config: item.config,
      systemKey: item.systemKey,
      position: item.position,
    })))
    views = [
      ...views,
      ...inserts.map(item => normalizeView({
        id: item.id,
        tableId: item.tableId,
        name: item.name,
        type: item.type,
        config: item.config,
        position: item.position,
        systemKey: item.systemKey,
      })),
    ]
  }

  // Keep default filters for untouched system views that somehow lost them.
  for (const key of keys) {
    const view = views.find(item => item.systemKey === key)
    if (!view || view.type !== 'grid') continue
    if (key === 'all') continue
    if (view.config.filter.conditions.length > 0) continue
    const config = systemViewConfig(key, fields)
    await db.update(viewsTable).set({ config, updatedAt: new Date() })
      .where(and(eq(viewsTable.id, view.id), eq(viewsTable.tableId, tableId)))
    views = views.map(item => (item.id === view.id ? ({ ...item, config } as View) : item))
  }

  return views
}
