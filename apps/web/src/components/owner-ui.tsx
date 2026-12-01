import type { ReactNode } from 'react'

/** Legacy platform classes — keep until owner screens migrate to kit Button/Field. */
export const ownerPrimary = 'platform-primary'
export const ownerSecondary = 'platform-secondary'
export const ownerInput = 'platform-input'

/** Kit re-exports for gradual migration (same look as /design-kit). */
export { Badge as KitBadge } from '@/components/ui/badge'
export { Button as KitButton } from '@/components/ui/button'
export { Modal as KitModal } from '@/components/ui/modal'

export function OwnerField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm text-ink-soft">{label}{children}</label>
}
