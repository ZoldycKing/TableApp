import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DesignKit } from './kit'

export const metadata: Metadata = {
  title: 'Design kit · Scatta',
  robots: { index: false, follow: false },
}

export default function DesignKitPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <DesignKit />
}
