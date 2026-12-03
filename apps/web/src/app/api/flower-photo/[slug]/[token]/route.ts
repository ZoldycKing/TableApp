import { attachments, db, rows } from '@tableapp/db'
import { and, eq, isNull } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { publishedV2Definition } from '@/lib/builder-v2-published'
import { fileDeliveryHeaders } from '@/lib/file-policy'
import { getFile } from '@/lib/storage'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string; token: string }> },
) {
  const { slug, token } = await params
  if (!slug || !token || slug.length > 200 || token.length > 128) {
    return new NextResponse('Not found', { status: 404 })
  }
  const definition = await publishedV2Definition(slug)
  const cfg = definition?.app.flower
  if (!cfg?.ordersTableId || !cfg.orderPhotoTokenFieldId || !cfg.orderPhotoFieldId) {
    return new NextResponse('Not found', { status: 404 })
  }
  const found = await db.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
  const row = found.find(item => String((item.data as Record<string, unknown>)[cfg.orderPhotoTokenFieldId!] ?? '') === token)
  if (!row) return new NextResponse('Not found', { status: 404 })
  const cell = (row.data as Record<string, unknown>)[cfg.orderPhotoFieldId]
  const key = Array.isArray(cell)
    ? cell.flatMap(item => (item && typeof item === 'object' && 'key' in item ? [String((item as { key: string }).key)] : []))[0]
    : null
  if (!key) return new NextResponse('Not found', { status: 404 })
  const [record] = await db.select().from(attachments).where(eq(attachments.key, key)).limit(1)
  if (!record || record.state !== 'ready' || record.scanStatus === 'infected') {
    return new NextResponse('Not found', { status: 404 })
  }
  const file = await getFile(key)
  if (!file) return new NextResponse('Not found', { status: 404 })
  const scrubbed = record.width != null && record.height != null
  return new NextResponse(file.body, {
    headers: {
      ...fileDeliveryHeaders(record.name, file.mime, record.mime, { scrubbed }),
      'Cache-Control': 'private, max-age=300',
    },
  })
}
