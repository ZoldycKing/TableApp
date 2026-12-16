import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { DevGuestAiForm } from './guest-ai-form'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Dev · Guest AI draft',
  robots: { index: false, follow: false },
}

export default function DevGuestAiPage() {
  if (process.env.NODE_ENV === 'production') notFound()
  return <DevGuestAiForm />
}
