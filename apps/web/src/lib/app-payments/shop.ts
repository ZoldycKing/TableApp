import { appPaymentShops, db } from '@tableapp/db'
import {
  appPaymentShopInputSchema,
  type AppPaymentKeyMode,
  type AppPaymentShopInput,
  type AppPaymentShopPublic,
} from '@tableapp/schema'
import { eq } from 'drizzle-orm'
import { decryptSecret, encryptSecret, secretHint, aiSecretsReady } from '@/lib/ai/encrypt'
import { appPaymentsAccess, appPaymentsProviderMode, appPaymentsWebhookUrl } from './config'
import { keyModeFromSecret } from './key-mode'
import { merchantProvider } from './provider'

/** Тот же AES-GCM ключ, что для ИИ; без него магазин не сохраняем. */
function secretsUnavailableReason(): string {
  return 'Сохранение ключа магазина сейчас недоступно. Обратитесь к администратору сервиса.'
}

function emptyPublic(
  patch: Partial<AppPaymentShopPublic> & Pick<AppPaymentShopPublic, 'available' | 'reason'>,
): AppPaymentShopPublic {
  return {
    connected: false,
    shopId: null,
    secretSaved: false,
    keyMode: null,
    fiscalEnabled: false,
    lastCheckOk: null,
    lastCheckAt: null,
    connectedAt: null,
    lastWebhookAt: null,
    webhookUrl: appPaymentsWebhookUrl(),
    ...patch,
  }
}

function toPublic(row: typeof appPaymentShops.$inferSelect): AppPaymentShopPublic {
  const mode = (['test', 'live', 'unknown'] as const).includes(row.keyMode as AppPaymentKeyMode)
    ? (row.keyMode as AppPaymentKeyMode)
    : 'unknown'
  return {
    connected: true,
    shopId: row.shopId,
    secretSaved: true,
    keyMode: mode,
    fiscalEnabled: row.fiscalEnabled,
    lastCheckOk: row.lastCheckOk,
    lastCheckAt: row.lastCheckAt?.toISOString() ?? null,
    connectedAt: row.connectedAt.toISOString(),
    lastWebhookAt: row.lastWebhookAt?.toISOString() ?? null,
    webhookUrl: appPaymentsWebhookUrl(),
    available: true,
    reason: null,
  }
}

export async function loadAppPaymentShop(appId: string, workspaceId: string): Promise<AppPaymentShopPublic> {
  const access = await appPaymentsAccess(workspaceId)
  if (!access.ok) {
    return emptyPublic({ available: false, reason: access.reason, webhookUrl: null })
  }
  if (!aiSecretsReady()) {
    return emptyPublic({ available: false, reason: secretsUnavailableReason() })
  }

  const [row] = await db.select().from(appPaymentShops).where(eq(appPaymentShops.appId, appId)).limit(1)
  if (!row || row.workspaceId !== workspaceId) {
    return emptyPublic({ available: true, reason: null })
  }
  return toPublic(row)
}

export async function saveAppPaymentShop(
  appId: string,
  workspaceId: string,
  input: AppPaymentShopInput,
): Promise<{ ok: true; shop: AppPaymentShopPublic } | { ok: false; error: string }> {
  const access = await appPaymentsAccess(workspaceId)
  if (!access.ok) return { ok: false, error: access.reason }
  if (!aiSecretsReady()) {
    return { ok: false, error: secretsUnavailableReason() }
  }
  const parsed = appPaymentShopInputSchema.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Проверьте идентификатор магазина и секретный ключ' }

  const provider = merchantProvider(appPaymentsProviderMode())
  const verified = await provider.verify({
    shopId: parsed.data.shopId,
    secretKey: parsed.data.secretKey,
  })
  if (!verified.ok) return { ok: false, error: verified.error }

  const now = new Date()
  const cipher = encryptSecret(parsed.data.secretKey)
  const hint = secretHint(parsed.data.secretKey)
  const keyMode = keyModeFromSecret(parsed.data.secretKey)
  await db
    .insert(appPaymentShops)
    .values({
      appId,
      workspaceId,
      shopId: parsed.data.shopId,
      secretCipher: cipher,
      secretHint: hint,
      keyMode,
      fiscalEnabled: parsed.data.fiscalEnabled,
      lastCheckOk: true,
      lastCheckAt: now,
      connectedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: appPaymentShops.appId,
      set: {
        shopId: parsed.data.shopId,
        secretCipher: cipher,
        secretHint: hint,
        keyMode,
        fiscalEnabled: parsed.data.fiscalEnabled,
        lastCheckOk: true,
        lastCheckAt: now,
        updatedAt: now,
      },
    })

  return { ok: true, shop: await loadAppPaymentShop(appId, workspaceId) }
}

export async function testAppPaymentShop(
  appId: string,
  workspaceId: string,
  draft?: AppPaymentShopInput | null,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const access = await appPaymentsAccess(workspaceId)
  if (!access.ok) return { ok: false, error: access.reason }

  const provider = merchantProvider(appPaymentsProviderMode())
  if (draft) {
    const parsed = appPaymentShopInputSchema.safeParse(draft)
    if (!parsed.success) return { ok: false, error: 'Проверьте идентификатор магазина и секретный ключ' }
    return provider.verify({ shopId: parsed.data.shopId, secretKey: parsed.data.secretKey })
  }

  if (!aiSecretsReady()) {
    return { ok: false, error: secretsUnavailableReason() }
  }
  const [row] = await db.select().from(appPaymentShops).where(eq(appPaymentShops.appId, appId)).limit(1)
  if (!row || row.workspaceId !== workspaceId) {
    return { ok: false, error: 'Сначала подключите магазин' }
  }
  let secret: string
  try {
    secret = decryptSecret(row.secretCipher)
  } catch {
    return { ok: false, error: 'Не удалось прочитать сохранённый ключ' }
  }
  const result = await provider.verify({ shopId: row.shopId, secretKey: secret })
  const now = new Date()
  await db
    .update(appPaymentShops)
    .set({ lastCheckOk: result.ok, lastCheckAt: now, updatedAt: now })
    .where(eq(appPaymentShops.appId, appId))
  return result
}

export async function disconnectAppPaymentShop(
  appId: string,
  workspaceId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const access = await appPaymentsAccess(workspaceId)
  if (!access.ok) return { ok: false, error: access.reason }
  await db.delete(appPaymentShops).where(eq(appPaymentShops.appId, appId))
  return { ok: true }
}

export async function touchAppPaymentWebhook(appId: string): Promise<void> {
  const now = new Date()
  await db
    .update(appPaymentShops)
    .set({ lastWebhookAt: now, updatedAt: now })
    .where(eq(appPaymentShops.appId, appId))
}

export async function loadShopCredentials(
  appId: string,
  workspaceId: string,
): Promise<{ shopId: string; secretKey: string; fiscalEnabled: boolean } | null> {
  const [row] = await db.select().from(appPaymentShops).where(eq(appPaymentShops.appId, appId)).limit(1)
  if (!row || row.workspaceId !== workspaceId) return null
  try {
    return {
      shopId: row.shopId,
      secretKey: decryptSecret(row.secretCipher),
      fiscalEnabled: row.fiscalEnabled,
    }
  } catch {
    return null
  }
}
