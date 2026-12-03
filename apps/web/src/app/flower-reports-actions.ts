'use server'

import type { AppV2 } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { publishedV2Context, withPublishedV2Read } from '@/lib/builder-v2-published'
import { buildFlowerReportsPayload } from '@/lib/flower-reports'
import {
  flowerReportAnchorDay,
  rangeForPeriod,
  type FlowerReportPayload,
  type FlowerReportPeriodKind,
  type FlowerReportRange,
} from '@/lib/flower-reports-shared'
import { RowWriteError } from '@/lib/row-mutations'

function requireReportsAccess(app: AppV2, actor: Awaited<ReturnType<typeof publishedV2Context>>['actor']) {
  const screenId = app.flower?.reportsScreenId
  if (!screenId) throw new RowWriteError('missing', 'Отчёты недоступны')
  if (!actor.authenticated || !canOpenAppV2Screen(app, actor, screenId)) {
    throw new RowWriteError('denied', 'Нет доступа')
  }
}

export async function loadFlowerReportsAction(
  slug: string,
  input: { period: FlowerReportPeriodKind; from?: string; to?: string },
): Promise<{ ok: true; data: FlowerReportPayload } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  const period = input?.period
  if (period !== 'today' && period !== '7d' && period !== '30d' && period !== 'custom') {
    return { ok: false, error: 'Проверьте период' }
  }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      requireReportsAccess(current.app, current.actor)
      const custom: FlowerReportRange | undefined =
        period === 'custom' && typeof input.from === 'string' && typeof input.to === 'string'
          ? { from: input.from, to: input.to }
          : undefined
      const range = rangeForPeriod(period, custom, flowerReportAnchorDay())
      const data = await buildFlowerReportsPayload(tx, current.app, current.tables, range)
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось загрузить отчёты.' }
  }
}
