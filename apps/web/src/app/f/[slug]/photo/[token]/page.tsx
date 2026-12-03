import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { FlowerPhotoConfirmClient } from '@/components/builder/v2/flower-photo-confirm'
import { loadFlowerPhotoPublicAction } from '@/app/flower-extras-actions'
import { CUSTOMER_APP_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; token: string }>
}): Promise<Metadata> {
  const { slug, token } = await params
  const result = await loadFlowerPhotoPublicAction(slug, token)
  if (!result.ok) return { title: 'Ссылка недействительна', ...CUSTOMER_APP_PAGE }
  return {
    title: `Букет · ${result.data.number || 'заказ'}`,
    ...CUSTOMER_APP_PAGE,
  }
}

export default async function FlowerPhotoConfirmPage({
  params,
}: {
  params: Promise<{ slug: string; token: string }>
}) {
  const { slug, token } = await params
  const result = await loadFlowerPhotoPublicAction(slug, token)
  if (!result.ok) notFound()
  return (
    <FlowerPhotoConfirmClient
      slug={slug}
      token={token}
      initial={result.data}
    />
  )
}
