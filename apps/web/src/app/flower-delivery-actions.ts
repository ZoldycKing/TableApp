'use server'
import { apps, db } from '@tableapp/db'
import { readAppDefinition } from '@tableapp/schema/app-definition'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { publishedV2Context } from '@/lib/builder-v2-published'
import { flowerDeliveryError, normalizeFlowerDelivery } from '@/lib/flower-delivery'
import { RowWriteError } from '@/lib/row-mutations'

type Result = { ok: true } | { ok: false; error: string }

/**
 * In-app owner save for «Доставка». The published app has no workspace session, so access is the
 * signed-in team member who can open the delivery screen. Writes `flower.delivery` to the published
 * definition and mirrors it into the draft so the next publish does not bring old slots back.
 */
export async function savePublishedFlowerDeliveryAction(slug: string, input: unknown): Promise<Result> {
  if (typeof slug !== 'string' || !slug || slug.length > 200 || !input || typeof input !== 'object') return { ok: false, error: 'Проверьте настройки доставки' }
  const delivery = normalizeFlowerDelivery(input)
  const problem = flowerDeliveryError(delivery)
  if (problem) return { ok: false, error: problem }
  try {
    const result = await db.transaction(async (tx): Promise<Result> => {
      const current = await publishedV2Context(slug, tx, true)
      const screenId = current.app.flower?.deliveryScreenId
      if (!screenId || !current.actor.authenticated || !canOpenAppV2Screen(current.app, current.actor, screenId)) {
        throw new RowWriteError('denied', 'У вас нет доступа к настройкам доставки')
      }
      const [record] = await tx.select().from(apps).where(eq(apps.id, current.record.id)).for('update')
      if (!record) throw new RowWriteError('missing', 'Приложение недоступно')
      const published = readAppDefinition(record.published)
      if (!published.ok || published.formatVersion !== 2 || !published.app.flower) throw new RowWriteError('invalid', 'Настройки приложения требуют проверки владельцем')
      const nextPublished = { ...published.app, flower: { ...published.app.flower, delivery } }
      const draft = readAppDefinition(record.draft)
      const nextDraft = draft.ok && draft.formatVersion === 2 && draft.app.flower
        ? { ...draft.app, flower: { ...draft.app.flower, delivery } }
        : null
      await tx.update(apps).set({
        published: nextPublished,
        ...(nextDraft ? { draft: nextDraft } : {}),
        updatedAt: new Date(),
      }).where(eq(apps.id, record.id))
      return { ok: true }
    })
    if (result.ok) {
      revalidatePath(`/a/${encodeURIComponent(slug)}`)
      revalidatePath('/apps')
    }
    return result
  } catch (error) {
    return { ok: false, error: error instanceof RowWriteError ? error.message : 'Не удалось сохранить. Повторите попытку.' }
  }
}
