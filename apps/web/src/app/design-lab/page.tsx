import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

export const metadata: Metadata = {
  title: 'Дизайн-система',
  robots: { index: false, follow: false },
}

/** Legacy route → живой макет `/design-kit` (dev only). */
export default function DesignLabPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  redirect('/design-kit')
}
