'use server'

import { apps, db } from '@tableapp/db'
import { eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import {
  type NotificationRecipeKind,
  type SaveNotificationChannelsInput,
  type SaveNotificationRecipeInput,
} from '@tableapp/schema'
import { authorizeApp } from '@/lib/authorize'
import { canAdminister } from '@/lib/roles'
import {
  assertAppInWorkspace,
  loadNotificationSettings,
  saveNotificationChannels,
  saveNotificationRecipe,
  setNotificationRecipeEnabled,
} from '@/lib/notifications/settings'

async function requireAppOwner(appId: string) {
  const auth = await authorizeApp(appId)
  if (!auth.ok) return auth
  if (!canAdminister(auth.member.role)) {
    return { ok: false as const, error: 'Настройки уведомлений доступны владельцу пространства' }
  }
  const [app] = await db.select({ id: apps.id, workspaceId: apps.workspaceId }).from(apps).where(eq(apps.id, appId)).limit(1)
  if (!app || app.workspaceId !== auth.member.workspaceId) {
    return { ok: false as const, error: 'Приложение не найдено' }
  }
  return { ok: true as const, member: auth.member, app }
}

export async function loadNotificationSettingsAction(appId: string) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  if (!(await assertAppInWorkspace(appId, gate.member.workspaceId))) {
    return { ok: false as const, error: 'Приложение не найдено' }
  }
  return {
    ok: true as const,
    settings: await loadNotificationSettings(appId, gate.member.workspaceId),
  }
}

export async function saveNotificationChannelsAction(
  appId: string,
  input: SaveNotificationChannelsInput,
) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  const result = await saveNotificationChannels(appId, gate.member.workspaceId, input)
  if (result.ok) revalidatePath(`/apps/${appId}/notifications`)
  return result
}

export async function saveNotificationRecipeAction(
  appId: string,
  input: SaveNotificationRecipeInput,
) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  const result = await saveNotificationRecipe(appId, gate.member.workspaceId, input)
  if (result.ok) revalidatePath(`/apps/${appId}/notifications`)
  return result
}

export async function setNotificationRecipeEnabledAction(
  appId: string,
  kind: NotificationRecipeKind,
  enabled: boolean,
) {
  const gate = await requireAppOwner(appId)
  if (!gate.ok) return gate
  const result = await setNotificationRecipeEnabled(appId, gate.member.workspaceId, kind, enabled)
  if (result.ok) revalidatePath(`/apps/${appId}/notifications`)
  return result
}
