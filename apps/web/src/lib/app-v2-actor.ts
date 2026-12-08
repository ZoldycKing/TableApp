/** Pure client-role check — safe for client components (no next/headers / db). */

/** True for a pure client actor (no owner/staff). Hides builder/owner chrome in client cabinets. */
export function isClientOnlyActor(actor: { authenticated?: boolean; roleIds?: readonly string[] } | null | undefined) {
  return Boolean(
    actor?.authenticated
    && actor.roleIds?.includes('client')
    && !actor.roleIds.some(id => id === 'owner' || id === 'staff'),
  )
}
