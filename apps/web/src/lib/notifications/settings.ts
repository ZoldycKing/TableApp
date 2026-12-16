import {
  appNotificationChannels,
  appNotificationDeliveries,
  appNotificationRecipes,
  apps,
  db,
} from '@tableapp/db'
import { and, desc, eq } from 'drizzle-orm'
import {
  NOTIFICATION_RECIPE_KINDS,
  NOTIFICATION_RECIPE_META,
  newId,
  notificationRecipeParamsSchema,
  saveNotificationChannelsInputSchema,
  saveNotificationRecipeInputSchema,
  type NotificationChannelsPublic,
  type NotificationDeliveryPublic,
  type NotificationRecipeKind,
  type NotificationRecipePublic,
  type NotificationSettingsPublic,
  type SaveNotificationChannelsInput,
  type SaveNotificationRecipeInput,
} from '@tableapp/schema'
import { aiSecretsReady, encryptTelegramToken, loadOwnerEmail } from './channels'

function asParams(raw: unknown) {
  const parsed = notificationRecipeParamsSchema.safeParse(raw ?? {})
  return parsed.success ? parsed.data : {}
}

function recipePublic(row: typeof appNotificationRecipes.$inferSelect): NotificationRecipePublic {
  return {
    id: row.id,
    kind: row.kind as NotificationRecipeKind,
    enabled: row.enabled,
    channel: row.channel as NotificationRecipePublic['channel'],
    params: asParams(row.params),
    template: row.template,
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Гарантирует строки рецептов и каналов для приложения. */
export async function ensureNotificationDefaults(appId: string, workspaceId: string) {
  const [existingChannels] = await db
    .select({ appId: appNotificationChannels.appId })
    .from(appNotificationChannels)
    .where(eq(appNotificationChannels.appId, appId))
    .limit(1)
  if (!existingChannels) {
    await db.insert(appNotificationChannels).values({
      appId,
      workspaceId,
      emailEnabled: false,
      telegramEnabled: false,
    }).onConflictDoNothing()
  }

  const existing = await db
    .select({ kind: appNotificationRecipes.kind })
    .from(appNotificationRecipes)
    .where(eq(appNotificationRecipes.appId, appId))
  const have = new Set(existing.map(row => row.kind))
  for (const kind of NOTIFICATION_RECIPE_KINDS) {
    if (have.has(kind)) continue
    const meta = NOTIFICATION_RECIPE_META[kind]
    await db.insert(appNotificationRecipes).values({
      id: newId('notificationRecipe'),
      appId,
      workspaceId,
      kind,
      enabled: false,
      channel: meta.defaultChannel,
      params: kind === 'reminder_before' ? { hoursBefore: 24 } : {},
      template: meta.defaultTemplate,
    }).onConflictDoNothing()
  }
}

export async function loadNotificationChannels(
  appId: string,
  workspaceId: string,
): Promise<NotificationChannelsPublic> {
  await ensureNotificationDefaults(appId, workspaceId)
  const [row] = await db
    .select()
    .from(appNotificationChannels)
    .where(and(eq(appNotificationChannels.appId, appId), eq(appNotificationChannels.workspaceId, workspaceId)))
    .limit(1)
  const ownerEmail = await loadOwnerEmail(workspaceId)
  return {
    emailEnabled: Boolean(row?.emailEnabled),
    ownerEmail,
    telegramEnabled: Boolean(row?.telegramEnabled),
    telegramConfigured: Boolean(row?.telegramBotTokenCipher && row?.telegramChatId),
    telegramHint: row?.telegramBotTokenHint ?? null,
    telegramChatId: row?.telegramChatId ?? null,
    secretsReady: aiSecretsReady(),
  }
}

export async function loadNotificationRecipes(
  appId: string,
  workspaceId: string,
): Promise<NotificationRecipePublic[]> {
  await ensureNotificationDefaults(appId, workspaceId)
  const rows = await db
    .select()
    .from(appNotificationRecipes)
    .where(and(eq(appNotificationRecipes.appId, appId), eq(appNotificationRecipes.workspaceId, workspaceId)))
  const byKind = new Map(rows.map(row => [row.kind, row]))
  return NOTIFICATION_RECIPE_KINDS.map(kind => {
    const row = byKind.get(kind)
    if (!row) {
      const meta = NOTIFICATION_RECIPE_META[kind]
      return {
        id: `pending_${kind}`,
        kind,
        enabled: false,
        channel: meta.defaultChannel,
        params: kind === 'reminder_before' ? { hoursBefore: 24 } : {},
        template: meta.defaultTemplate,
        updatedAt: new Date(0).toISOString(),
      }
    }
    return recipePublic(row)
  })
}

export async function loadNotificationDeliveries(
  appId: string,
  workspaceId: string,
  limit = 20,
): Promise<NotificationDeliveryPublic[]> {
  const rows = await db
    .select({
      id: appNotificationDeliveries.id,
      channel: appNotificationDeliveries.channel,
      status: appNotificationDeliveries.status,
      error: appNotificationDeliveries.error,
      recipientHint: appNotificationDeliveries.recipientHint,
      preview: appNotificationDeliveries.preview,
      createdAt: appNotificationDeliveries.createdAt,
      kind: appNotificationRecipes.kind,
    })
    .from(appNotificationDeliveries)
    .leftJoin(appNotificationRecipes, eq(appNotificationRecipes.id, appNotificationDeliveries.recipeId))
    .where(and(
      eq(appNotificationDeliveries.appId, appId),
      eq(appNotificationDeliveries.workspaceId, workspaceId),
    ))
    .orderBy(desc(appNotificationDeliveries.createdAt))
    .limit(limit)

  return rows.map(row => ({
    id: row.id,
    recipeKind: (row.kind as NotificationRecipeKind | null) ?? null,
    channel: row.channel as NotificationDeliveryPublic['channel'],
    status: row.status as NotificationDeliveryPublic['status'],
    error: row.error,
    recipientHint: row.recipientHint,
    preview: row.preview,
    createdAt: row.createdAt.toISOString(),
  }))
}

export async function loadNotificationSettings(
  appId: string,
  workspaceId: string,
): Promise<NotificationSettingsPublic> {
  const [channels, recipes, deliveries] = await Promise.all([
    loadNotificationChannels(appId, workspaceId),
    loadNotificationRecipes(appId, workspaceId),
    loadNotificationDeliveries(appId, workspaceId),
  ])
  return { channels, recipes, deliveries }
}

export async function saveNotificationChannels(
  appId: string,
  workspaceId: string,
  input: SaveNotificationChannelsInput,
): Promise<{ ok: true; channels: NotificationChannelsPublic } | { ok: false; error: string }> {
  const parsed = saveNotificationChannelsInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Проверьте поля каналов' }

  await ensureNotificationDefaults(appId, workspaceId)
  const [current] = await db
    .select()
    .from(appNotificationChannels)
    .where(eq(appNotificationChannels.appId, appId))
    .limit(1)

  let cipher = current?.telegramBotTokenCipher ?? null
  let hint = current?.telegramBotTokenHint ?? null
  if (parsed.data.telegramBotToken) {
    if (!aiSecretsReady()) {
      return { ok: false, error: 'Сохранение токена сейчас недоступно' }
    }
    const encrypted = encryptTelegramToken(parsed.data.telegramBotToken)
    cipher = encrypted.cipher
    hint = encrypted.hint
  }

  const chatId = parsed.data.telegramChatId === undefined
    ? (current?.telegramChatId ?? null)
    : parsed.data.telegramChatId

  if (parsed.data.telegramEnabled && (!cipher || !chatId)) {
    return { ok: false, error: 'Для Telegram укажите токен бота и chat id' }
  }

  await db.insert(appNotificationChannels).values({
    appId,
    workspaceId,
    emailEnabled: parsed.data.emailEnabled,
    telegramEnabled: parsed.data.telegramEnabled,
    telegramBotTokenCipher: cipher,
    telegramBotTokenHint: hint,
    telegramChatId: chatId,
    updatedAt: new Date(),
  }).onConflictDoUpdate({
    target: appNotificationChannels.appId,
    set: {
      emailEnabled: parsed.data.emailEnabled,
      telegramEnabled: parsed.data.telegramEnabled,
      telegramBotTokenCipher: cipher,
      telegramBotTokenHint: hint,
      telegramChatId: chatId,
      updatedAt: new Date(),
    },
  })

  return { ok: true, channels: await loadNotificationChannels(appId, workspaceId) }
}

export async function saveNotificationRecipe(
  appId: string,
  workspaceId: string,
  input: SaveNotificationRecipeInput,
): Promise<{ ok: true; recipe: NotificationRecipePublic } | { ok: false; error: string }> {
  const parsed = saveNotificationRecipeInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Проверьте параметры рецепта' }

  await ensureNotificationDefaults(appId, workspaceId)
  const params = parsed.data.kind === 'reminder_before'
    ? { ...parsed.data.params, hoursBefore: parsed.data.params.hoursBefore ?? 24 }
    : parsed.data.params

  const [existing] = await db
    .select()
    .from(appNotificationRecipes)
    .where(and(
      eq(appNotificationRecipes.appId, appId),
      eq(appNotificationRecipes.kind, parsed.data.kind),
    ))
    .limit(1)

  const now = new Date()
  if (existing) {
    await db.update(appNotificationRecipes).set({
      enabled: parsed.data.enabled,
      channel: parsed.data.channel,
      params,
      template: parsed.data.template,
      updatedAt: now,
    }).where(eq(appNotificationRecipes.id, existing.id))
  } else {
    await db.insert(appNotificationRecipes).values({
      id: newId('notificationRecipe'),
      appId,
      workspaceId,
      kind: parsed.data.kind,
      enabled: parsed.data.enabled,
      channel: parsed.data.channel,
      params,
      template: parsed.data.template,
      createdAt: now,
      updatedAt: now,
    })
  }

  const recipes = await loadNotificationRecipes(appId, workspaceId)
  const recipe = recipes.find(item => item.kind === parsed.data.kind)
  if (!recipe) return { ok: false, error: 'Рецепт не найден' }
  return { ok: true, recipe }
}

export async function setNotificationRecipeEnabled(
  appId: string,
  workspaceId: string,
  kind: NotificationRecipeKind,
  enabled: boolean,
): Promise<{ ok: true; recipe: NotificationRecipePublic } | { ok: false; error: string }> {
  await ensureNotificationDefaults(appId, workspaceId)
  const [existing] = await db
    .select()
    .from(appNotificationRecipes)
    .where(and(eq(appNotificationRecipes.appId, appId), eq(appNotificationRecipes.kind, kind)))
    .limit(1)
  if (!existing) return { ok: false, error: 'Рецепт не найден' }
  await db.update(appNotificationRecipes)
    .set({ enabled, updatedAt: new Date() })
    .where(eq(appNotificationRecipes.id, existing.id))
  return { ok: true, recipe: recipePublic({ ...existing, enabled, updatedAt: new Date() }) }
}

export async function assertAppInWorkspace(appId: string, workspaceId: string) {
  const [app] = await db
    .select({ id: apps.id, workspaceId: apps.workspaceId })
    .from(apps)
    .where(eq(apps.id, appId))
    .limit(1)
  return Boolean(app && app.workspaceId === workspaceId)
}
