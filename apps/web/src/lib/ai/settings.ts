import { aiProviders, db, workspaceAiSettings } from '@tableapp/db'
import {
  AI_BUILTIN_MODEL_NAME,
  AI_PROVIDER_KINDS,
  newId,
  type AiProviderKind,
  type AiProviderPublic,
  type AiSettingsView,
  type AiSource,
  type SaveAiProviderInput,
  type UpdateAiProviderInput,
} from '@tableapp/schema'
import { and, asc, eq } from 'drizzle-orm'
import { aiSecretsHint, aiSecretsReady, decryptSecret, encryptSecret, maskSecret, secretHint } from './encrypt'
import { AiError } from './errors'
import { gigachatConfigured } from './providers/gigachat'
import { mockAllowed } from './providers/mock'
import { aiUsageSnapshot } from './usage'

function toPublic(row: typeof aiProviders.$inferSelect): AiProviderPublic {
  return {
    id: row.id,
    kind: row.kind as AiProviderKind,
    label: row.label,
    model: row.model,
    baseUrl: row.baseUrl,
    apiKeyMasked: maskSecret('', row.apiKeyHint),
    riskAcceptedAt: row.riskAcceptedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

function builtinStatus(): AiSettingsView['builtin'] {
  if (gigachatConfigured()) {
    return { available: true, reason: null, modelName: AI_BUILTIN_MODEL_NAME }
  }
  if (mockAllowed()) {
    return {
      available: true,
      reason: 'GIGACHAT_AUTH_KEY не задан — в разработке отвечает учебная модель.',
      modelName: 'Учебная модель (mock)',
    }
  }
  return {
    available: false,
    reason: 'Встроенная модель недоступна: на сервере нет GIGACHAT_AUTH_KEY.',
    modelName: AI_BUILTIN_MODEL_NAME,
  }
}

export async function loadAiSettings(workspaceId: string): Promise<AiSettingsView> {
  const [settings] = await db
    .select()
    .from(workspaceAiSettings)
    .where(eq(workspaceAiSettings.workspaceId, workspaceId))
    .limit(1)

  const providers = await db
    .select()
    .from(aiProviders)
    .where(eq(aiProviders.workspaceId, workspaceId))
    .orderBy(asc(aiProviders.createdAt))

  const source: AiSource = settings?.source === 'custom' ? 'custom' : 'builtin'
  const activeProviderId = settings?.activeProviderId ?? null
  const activeExists = activeProviderId
    ? providers.some((provider) => provider.id === activeProviderId)
    : false

  const usage = await aiUsageSnapshot(workspaceId)
  const secretsReady = aiSecretsReady()

  return {
    source: source === 'custom' && activeExists ? 'custom' : 'builtin',
    activeProviderId: source === 'custom' && activeExists ? activeProviderId : null,
    builtin: builtinStatus(),
    usage: {
      requestsUsed: usage.requestsUsed,
      requestsLimit: usage.requestsLimit,
      tokensUsed: usage.tokensUsed,
      tokensLimit: usage.tokensLimit,
      resetsAt: usage.resetsAt,
      periodKey: usage.periodKey,
    },
    builtinLimitApplies: !(source === 'custom' && activeExists),
    providers: providers.map(toPublic),
    secretsReady,
    secretsHint: aiSecretsHint(),
  }
}

export async function ensureAiSettingsRow(workspaceId: string): Promise<void> {
  await db
    .insert(workspaceAiSettings)
    .values({ workspaceId, source: 'builtin', activeProviderId: null, updatedAt: new Date() })
    .onConflictDoNothing()
}

export async function saveAiProvider(
  workspaceId: string,
  input: SaveAiProviderInput,
): Promise<AiProviderPublic> {
  if (!aiSecretsReady()) {
    throw new AiError('SECRETS_KEY_MISSING', aiSecretsHint() ?? 'Нет AI_SECRETS_KEY')
  }
  if (!AI_PROVIDER_KINDS.includes(input.kind)) {
    throw new AiError('INVALID_INPUT', 'Неизвестный тип провайдера')
  }
  if (input.kind === 'openai_compatible' && !input.baseUrl?.trim()) {
    throw new AiError('INVALID_INPUT', 'Для OpenAI-совместимого API укажите базовый URL')
  }

  const now = new Date()
  const id = newId('aiProvider')
  const cipher = encryptSecret(input.apiKey)
  const hint = secretHint(input.apiKey)
  const baseUrl = input.baseUrl?.trim() || null

  await db.insert(aiProviders).values({
    id,
    workspaceId,
    kind: input.kind,
    label: input.label.trim(),
    model: input.model.trim(),
    baseUrl,
    apiKeyCipher: cipher,
    apiKeyHint: hint,
    riskAcceptedAt: now,
    createdAt: now,
    updatedAt: now,
  })

  const [row] = await db.select().from(aiProviders).where(eq(aiProviders.id, id)).limit(1)
  if (!row) throw new AiError('PROVIDER_ERROR', 'Не удалось сохранить модель')
  return toPublic(row)
}

export async function updateAiProvider(
  workspaceId: string,
  input: UpdateAiProviderInput,
): Promise<AiProviderPublic> {
  if (!aiSecretsReady()) {
    throw new AiError('SECRETS_KEY_MISSING', aiSecretsHint() ?? 'Нет AI_SECRETS_KEY')
  }

  const [existing] = await db
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, input.id), eq(aiProviders.workspaceId, workspaceId)))
    .limit(1)
  if (!existing) throw new AiError('INVALID_INPUT', 'Модель не найдена')

  const now = new Date()
  const patch: Partial<typeof aiProviders.$inferInsert> = {
    label: input.label.trim(),
    model: input.model.trim(),
    baseUrl: input.baseUrl?.trim() || null,
    riskAcceptedAt: now,
    updatedAt: now,
  }
  if (input.apiKey && input.apiKey.length >= 8) {
    patch.apiKeyCipher = encryptSecret(input.apiKey)
    patch.apiKeyHint = secretHint(input.apiKey)
  }

  await db.update(aiProviders).set(patch).where(eq(aiProviders.id, existing.id))
  const [row] = await db.select().from(aiProviders).where(eq(aiProviders.id, existing.id)).limit(1)
  if (!row) throw new AiError('PROVIDER_ERROR', 'Не удалось обновить модель')
  return toPublic(row)
}

export async function deleteAiProvider(workspaceId: string, providerId: string): Promise<void> {
  const [existing] = await db
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, providerId), eq(aiProviders.workspaceId, workspaceId)))
    .limit(1)
  if (!existing) throw new AiError('INVALID_INPUT', 'Модель не найдена')

  await db.delete(aiProviders).where(eq(aiProviders.id, providerId))

  const [settings] = await db
    .select()
    .from(workspaceAiSettings)
    .where(eq(workspaceAiSettings.workspaceId, workspaceId))
    .limit(1)
  if (settings?.activeProviderId === providerId) {
    await db
      .update(workspaceAiSettings)
      .set({ source: 'builtin', activeProviderId: null, updatedAt: new Date() })
      .where(eq(workspaceAiSettings.workspaceId, workspaceId))
  }
}

export async function setAiSource(
  workspaceId: string,
  source: AiSource,
  providerId?: string | null,
): Promise<void> {
  await ensureAiSettingsRow(workspaceId)
  if (source === 'builtin') {
    await db
      .update(workspaceAiSettings)
      .set({ source: 'builtin', activeProviderId: null, updatedAt: new Date() })
      .where(eq(workspaceAiSettings.workspaceId, workspaceId))
    return
  }
  if (!providerId) throw new AiError('INVALID_INPUT', 'Выберите свою модель')
  const [provider] = await db
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, providerId), eq(aiProviders.workspaceId, workspaceId)))
    .limit(1)
  if (!provider) throw new AiError('INVALID_INPUT', 'Модель не найдена')
  await db
    .update(workspaceAiSettings)
    .set({ source: 'custom', activeProviderId: providerId, updatedAt: new Date() })
    .where(eq(workspaceAiSettings.workspaceId, workspaceId))
}

export async function decryptProviderKey(workspaceId: string, providerId: string): Promise<{
  kind: AiProviderKind
  model: string
  baseUrl: string | null
  apiKey: string
  label: string
}> {
  if (!aiSecretsReady()) {
    throw new AiError('SECRETS_KEY_MISSING', aiSecretsHint() ?? 'Нет AI_SECRETS_KEY')
  }
  const [row] = await db
    .select()
    .from(aiProviders)
    .where(and(eq(aiProviders.id, providerId), eq(aiProviders.workspaceId, workspaceId)))
    .limit(1)
  if (!row) throw new AiError('INVALID_INPUT', 'Модель не найдена')
  return {
    kind: row.kind as AiProviderKind,
    model: row.model,
    baseUrl: row.baseUrl,
    apiKey: decryptSecret(row.apiKeyCipher),
    label: row.label,
  }
}
