'use server'

import type { AppV2Json } from '@tableapp/schema/app-v2'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { revalidatePath } from 'next/cache'
import { publishedV2Context, publishedV2Definition, withPublishedV2Read } from '@/lib/builder-v2-published'
import {
  listFlowerBouquetStockItems,
  loadFlowerPhotoByToken,
  respondFlowerOrderPhoto,
  saveFlowerDayBouquet,
  saveFlowerOrderPhoto,
  suggestFlowerDayBouquet,
  type FlowerBouquetStockPickItem,
  type FlowerDayBouquetSuggestLine,
  type FlowerPhotoPublicDto,
} from '@/lib/flower-extras'
import { parseFlowerBouquetLines, type FlowerBouquetLine } from '@/lib/flower-bouquet-shared'
import { RowWriteError, writeRows } from '@/lib/row-mutations'

function requireTeam(app: NonNullable<Awaited<ReturnType<typeof publishedV2Context>>>, screens: (string | undefined)[]) {
  const ids = screens.filter(Boolean) as string[]
  if (!app.actor.authenticated || !ids.some(screenId => canOpenAppV2Screen(app.app, app.actor, screenId))) {
    throw new RowWriteError('denied', 'Нет доступа')
  }
}

export async function loadFlowerPhotoPublicAction(
  slug: string,
  token: string,
): Promise<{ ok: true; data: FlowerPhotoPublicDto } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Ссылка недействительна' }
  if (typeof token !== 'string' || !token || token.length > 128) return { ok: false, error: 'Ссылка недействительна' }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      const data = await loadFlowerPhotoByToken({ tx }, current.app, token)
      if (!data) return { ok: false as const, error: 'Ссылка недействительна' }
      return { ok: true as const, data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось открыть страницу.' }
  }
}

export async function respondFlowerPhotoPublicAction(
  slug: string,
  input: { token: string; decision: 'confirmed' | 'change'; comment?: string },
): Promise<{ ok: true; status: string } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Ссылка недействительна' }
  if (!input || typeof input !== 'object' || typeof input.token !== 'string' || !input.token) {
    return { ok: false, error: 'Ссылка недействительна' }
  }
  if (input.decision !== 'confirmed' && input.decision !== 'change') return { ok: false, error: 'Выберите действие' }
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Ссылка недействительна')
    const result = await writeRows(definition.app.workspaceId, async context => {
      const current = await publishedV2Context(slug, context.tx, true)
      return respondFlowerOrderPhoto(
        context,
        current.app,
        input.token,
        input.decision,
        typeof input.comment === 'string' ? input.comment : '',
      )
    })
    revalidatePath(`/f/${encodeURIComponent(slug)}/photo/${encodeURIComponent(input.token)}`)
    revalidatePath(`/a/${encodeURIComponent(slug)}`)
    return { ok: true, status: result.status }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось сохранить ответ.' }
  }
}

export async function saveFlowerOrderPhotoAction(
  slug: string,
  input: { orderId: string; photos: unknown; refreshToken?: boolean },
): Promise<{ ok: true; token: string; link: string } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  if (!input || typeof input !== 'object' || typeof input.orderId !== 'string' || !input.orderId) {
    return { ok: false, error: 'Проверьте заказ' }
  }
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const result = await writeRows(definition.app.workspaceId, async context => {
      const current = await publishedV2Context(slug, context.tx, true)
      requireTeam(current, [current.app.flower?.ordersScreenId, current.app.flower?.todayScreenId])
      return saveFlowerOrderPhoto(context, current.app, current.actor, input.orderId, input.photos, {
        refreshToken: Boolean(input.refreshToken),
      })
    })
    revalidatePath(`/a/${encodeURIComponent(slug)}`)
    return {
      ok: true,
      token: result.token,
      link: `/f/${encodeURIComponent(slug)}/photo/${encodeURIComponent(result.token)}`,
    }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось сохранить фото.' }
  }
}

export async function suggestFlowerDayBouquetAction(
  slug: string,
  seedItemId?: string,
): Promise<
  | { ok: true; lines: FlowerDayBouquetSuggestLine[]; basePrice: number; discount: number; name: string }
  | { ok: false; error: string }
> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      requireTeam(current, [current.app.flower?.todayScreenId, current.app.flower?.bouquetsScreenId])
      const data = await suggestFlowerDayBouquet(
        { tx },
        current.app,
        typeof seedItemId === 'string' ? seedItemId : undefined,
      )
      return { ok: true as const, ...data }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось подобрать состав.' }
  }
}

export async function listFlowerBouquetStockAction(
  slug: string,
): Promise<{ ok: true; items: FlowerBouquetStockPickItem[] } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  try {
    return await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      requireTeam(current, [
        current.app.flower?.todayScreenId,
        current.app.flower?.bouquetsScreenId,
        current.app.flower?.skladScreenId,
      ])
      const items = await listFlowerBouquetStockItems({ tx }, current.app)
      return { ok: true as const, items }
    })
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось загрузить склад.' }
  }
}

export async function saveFlowerDayBouquetAction(
  slug: string,
  input: {
    name: string
    lines: unknown
    discountPercent: number
    basePrice?: number | null
  },
): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  if (typeof slug !== 'string' || !slug || slug.length > 200) return { ok: false, error: 'Приложение недоступно' }
  if (!input || typeof input !== 'object') return { ok: false, error: 'Проверьте букет дня' }
  const lines: FlowerBouquetLine[] = Array.isArray(input.lines)
    ? parseFlowerBouquetLines(JSON.stringify({ lines: input.lines }))
    : parseFlowerBouquetLines(input.lines as AppV2Json)
  try {
    const definition = await publishedV2Definition(slug)
    if (!definition) throw new RowWriteError('missing', 'Приложение недоступно')
    const result = await writeRows(definition.app.workspaceId, async context => {
      const current = await publishedV2Context(slug, context.tx, true)
      requireTeam(current, [current.app.flower?.todayScreenId, current.app.flower?.bouquetsScreenId])
      return saveFlowerDayBouquet(context, current.app, current.actor, {
        name: typeof input.name === 'string' ? input.name : 'Букет дня',
        lines,
        discountPercent: Number(input.discountPercent),
        basePrice: input.basePrice == null ? null : Number(input.basePrice),
      })
    })
    revalidatePath(`/a/${encodeURIComponent(slug)}`)
    return { ok: true, id: result.id }
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось сохранить букет дня.' }
  }
}
