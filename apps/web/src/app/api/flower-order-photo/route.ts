import { NextResponse } from 'next/server'
import { canOpenAppV2Screen } from '@tableapp/schema/app-v2'
import { publishedV2Context, withPublishedV2Read } from '@/lib/builder-v2-published'
import { imageMime, MAX_FILE_BYTES, MAX_FILE_MB, SOURCE_IMAGE_MIME, validateFileContent, validateFileMetadata } from '@/lib/file-policy'
import { storeAttachment } from '@/lib/file-upload'
import { isPlanLimitError } from '@/lib/limits'
import { RowWriteError } from '@/lib/row-mutations'
import { explainToCustomer } from '@tableapp/schema'

export async function POST(request: Request) {
  const fail = (error: string, status: number) =>
    NextResponse.json({ ok: false, error }, { status, headers: { 'Cache-Control': 'private, no-store' } })
  if (Number(request.headers.get('content-length')) > MAX_FILE_BYTES + 65536) {
    return fail(`Файл больше ${MAX_FILE_MB} МБ`, 413)
  }
  let body: FormData
  try { body = await request.formData() } catch { return fail('Не удалось прочитать файл', 400) }
  const file = body.get('file')
  const slug = body.get('slug')
  if (!(file instanceof File) || typeof slug !== 'string' || !slug || slug.length > 200) {
    return fail('Проверьте файл и приложение', 400)
  }
  try {
    const access = await withPublishedV2Read(async tx => {
      const current = await publishedV2Context(slug, tx)
      const flower = current.app.flower
      if (!flower?.orderPhotoFieldId || !flower.ordersScreenId) throw new RowWriteError('denied', 'Подтверждение фото не настроено')
      if (!current.actor.authenticated || !current.actor.id) throw new RowWriteError('denied', 'Нужно войти')
      if (!canOpenAppV2Screen(current.app, current.actor, flower.ordersScreenId)
        && !(flower.todayScreenId && canOpenAppV2Screen(current.app, current.actor, flower.todayScreenId))) {
        throw new RowWriteError('denied', 'Нет доступа к заказам')
      }
      return { workspaceId: current.app.workspaceId, uploadedBy: current.actor.id }
    })
    const metadataError = validateFileMetadata(file)
    if (metadataError) return fail(metadataError, 400)
    const bytes = new Uint8Array(await file.arrayBuffer())
    const contentError = validateFileContent({ name: file.name, type: file.type, bytes })
    if (contentError) return fail(contentError, 400)
    const detected = imageMime(bytes)
    if (!detected || !SOURCE_IMAGE_MIME.has(detected)) {
      return fail('Для фотографий выберите PNG, JPEG, WebP, GIF или HEIC', 400)
    }
    const attachment = await storeAttachment(access.workspaceId, access.uploadedBy, 'runtime', {
      name: file.name,
      type: file.type,
      bytes,
    })
    if (attachment.scanStatus === 'infected') {
      return fail('Файл заблокирован: обнаружена угроза. Выберите другой файл.', 400)
    }
    return NextResponse.json({ ok: true, attachment }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    if (error instanceof RowWriteError) return fail(error.message, error.code === 'conflict' ? 409 : 403)
    if (isPlanLimitError(error)) return fail(explainToCustomer(), 413)
    return fail('Не удалось загрузить файл. Повторите попытку.', 503)
  }
}
