'use server'

import { rows } from '@tableapp/db'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { publishedV2Context, publishedV2Definition, withPublishedV2Read } from '@/lib/builder-v2-published'
import {
  buildFlowerTodayPayload,
  type FlowerTodayPayload,
} from '@/lib/flower-today-payload'
import { flowerTodayNow } from '@/lib/flower-today-shared'
import type { Transaction } from '@/lib/db-transaction'
import {
  updateFlowerOrderStatus,
  type FlowerOrderNeed,
  type FlowerOrderStatusTarget,
} from '@/lib/flower-order-assemble'
import { RowWriteError, writeRows } from '@/lib/row-mutations'

export type {
  FlowerTodayAssembleDto,
  FlowerTodayOrderDto,
  FlowerTodayPayload,
  FlowerTodaySlotDto,
  FlowerSoonSellDto,
} from '@/lib/flower-today-payload'

type TodayResult = { ok: true; data: FlowerTodayPayload } | { ok: false; error: string }
type StatusResult =
  | { ok: true }
  | { ok: false; error: string; shortages?: FlowerOrderNeed[] }

function requireFlowerAccess(app: AppV2, actor: Awaited<ReturnType<typeof publishedV2Context>>['actor']) {
  const cfg = app.flower
  if (!cfg) throw new RowWriteError('denied', 'Склад цветка не настроен')
  const screens = [cfg.todayScreenId, cfg.ordersScreenId].filter(Boolean) as string[]
  if (!actor.authenticated || !screens.some(screenId => canOpenAppV2Screen(app, actor, screenId))) {
    throw new RowWriteError('denied', 'Нет доступа к заказам')
  }
  return cfg
}

async function loadTableRows(tx: Transaction, tableId: string | undefined) {
  if (!tableId) return []
  return tx.select().from(rows).where(and(eq(rows.tableId, tableId), isNull(rows.deletedAt)))
}

export async function loadFlowerTodayAction(slug: string): Promise<TodayResult> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      const cfg = requireFlowerAccess(current.app, current.actor)
      const tableIds = [
        cfg.ordersTableId,
        cfg.salesTableId,
        cfg.itemsTableId,
        cfg.batchesTableId,
      ].filter(Boolean) as string[]
      const loaded = (await Promise.all(tableIds.map(id => loadTableRows(tx, id)))).flat()
      const data = buildFlowerTodayPayload({
        app: current.app,
        tables: current.tables,
        rows: loaded.map(row => ({ id: row.id, tableId: row.tableId, data: row.data as Record<string, unknown> })),
        now: flowerTodayNow(),
      })
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось загрузить «Сегодня».' }
  }
}

const STATUS_TARGETS = new Set<FlowerOrderStatusTarget>(['new', 'collecting', 'ready', 'delivery', 'done', 'cancelled'])

export async function updatePublishedFlowerOrderStatusAction(
  slug: string,
  input: { orderId: string; next: FlowerOrderStatusTarget; forceShortfall?: boolean },
): Promise<StatusResult> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  if (!input || typeof input !== 'object' || typeof input.orderId !== 'string' || !input.orderId) {
    return { ok: false, error: 'Проверьте заказ' }
  }
  if (!STATUS_TARGETS.has(input.next)) return { ok: false, error: 'Недопустимый статус' }
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const result = await writeRows(definition.app.workspaceId, async context => {
      const current = await publishedV2Context(slug, context.tx, true)
      requireFlowerAccess(current.app, current.actor)
      if (!current.actor.id) throw new RowWriteError('denied', 'Для сохранения нужно войти')
      const updated = await updateFlowerOrderStatus(context, current.app, current.actor, {
        orderId: input.orderId,
        next: input.next,
        forceShortfall: Boolean(input.forceShortfall),
        now: flowerTodayNow(),
      })
      if (!updated.ok) {
        return { ok: false as const, error: 'Не хватает цветов на складе', shortages: updated.shortages }
      }
      return { ok: true as const }
    })
    if (result.ok) {
      revalidatePath(`/a/${encodeURIComponent(slug)}`)
      revalidatePath('/apps')
    }
    return result
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось обновить статус.' }
  }
}
