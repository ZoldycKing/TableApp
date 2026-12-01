'use client'

import dynamic from 'next/dynamic'
import { usePathname } from 'next/navigation'

const ENDPOINT = process.env.NEXT_PUBLIC_AGENTATION_URL

const Toolbar = process.env.NODE_ENV === 'development' && ENDPOINT
  ? dynamic(() => import('agentation').then(module => module.Agentation), { ssr: false })
  : null

export function AgentationDevtools() {
  const pathname = usePathname()
  if (!Toolbar || !ENDPOINT) return null
  // Keep the floating toolbar off published /a apps — it overlaps inventory/CRM chrome.
  if (pathname?.startsWith('/a/') || pathname?.startsWith('/p/') || pathname?.startsWith('/dispatch-shot') || pathname?.startsWith('/projects-shot') || pathname?.startsWith('/support-shot') || pathname?.startsWith('/service-shot')) return null

  return (
    <Toolbar
      key={pathname}
      appName="Scatta"
      endpoint={ENDPOINT}
      enableKeyboardShortcuts={false}
      className="hidden md:block"
    />
  )
}
