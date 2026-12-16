'use server'

import {
  saveAiProviderInputSchema,
  updateAiProviderInputSchema,
  aiProviderKindSchema,
  type AiSettingsView,
  type AiSource,
} from '@tableapp/schema'
import { revalidatePath } from 'next/cache'
import { canAdminister } from '@/lib/roles'
import { currentMember } from '@/lib/session'
import {
  deleteAiProvider,
  isAiError,
  loadAiSettings,
  saveAiProvider,
  setAiSource,
  testConnection,
  updateAiProvider,
} from '@/lib/ai'

const NOT_OWNER = 'Настраивать ИИ-модель может только владелец пространства'

async function requireOwner() {
  const member = await currentMember()
  if (!member) return { ok: false as const, error: 'Нужно войти в систему' }
  if (!canAdminister(member.role)) return { ok: false as const, error: NOT_OWNER }
  return { ok: true as const, member }
}

function fail(error: unknown): { ok: false; error: string } {
  if (isAiError(error)) return { ok: false, error: error.message }
  if (error instanceof Error && error.message) return { ok: false, error: error.message }
  return { ok: false, error: 'Не удалось выполнить действие' }
}

export async function loadAiSettingsAction(): Promise<
  { ok: true; settings: AiSettingsView } | { ok: false; error: string }
> {
  const auth = await requireOwner()
  if (!auth.ok) return auth
  try {
    const settings = await loadAiSettings(auth.member.workspaceId)
    return { ok: true, settings }
  } catch (error) {
    return fail(error)
  }
}

export async function saveAiProviderAction(
  raw: unknown,
): Promise<{ ok: true; settings: AiSettingsView } | { ok: false; error: string }> {
  const auth = await requireOwner()
  if (!auth.ok) return auth
  const parsed = saveAiProviderInputSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Проверьте поля формы' }
  }
  try {
    const provider = await saveAiProvider(auth.member.workspaceId, parsed.data)
    await setAiSource(auth.member.workspaceId, 'custom', provider.id)
    revalidatePath('/ai')
    const settings = await loadAiSettings(auth.member.workspaceId)
    return { ok: true, settings }
  } catch (error) {
    return fail(error)
  }
}

export async function updateAiProviderAction(
  raw: unknown,
): Promise<{ ok: true; settings: AiSettingsView } | { ok: false; error: string }> {
  const auth = await requireOwner()
  if (!auth.ok) return auth
  const parsed = updateAiProviderInputSchema.safeParse(raw)
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Проверьте поля формы' }
  }
  try {
    await updateAiProvider(auth.member.workspaceId, parsed.data)
    revalidatePath('/ai')
    const settings = await loadAiSettings(auth.member.workspaceId)
    return { ok: true, settings }
  } catch (error) {
    return fail(error)
  }
}

export async function deleteAiProviderAction(
  providerId: string,
): Promise<{ ok: true; settings: AiSettingsView } | { ok: false; error: string }> {
  const auth = await requireOwner()
  if (!auth.ok) return auth
  if (typeof providerId !== 'string' || providerId.length < 4) {
    return { ok: false, error: 'Модель не найдена' }
  }
  try {
    await deleteAiProvider(auth.member.workspaceId, providerId)
    revalidatePath('/ai')
    const settings = await loadAiSettings(auth.member.workspaceId)
    return { ok: true, settings }
  } catch (error) {
    return fail(error)
  }
}

export async function setAiSourceAction(
  source: AiSource,
  providerId?: string | null,
): Promise<{ ok: true; settings: AiSettingsView } | { ok: false; error: string }> {
  const auth = await requireOwner()
  if (!auth.ok) return auth
  if (source !== 'builtin' && source !== 'custom') {
    return { ok: false, error: 'Неизвестный источник модели' }
  }
  try {
    await setAiSource(auth.member.workspaceId, source, providerId)
    revalidatePath('/ai')
    const settings = await loadAiSettings(auth.member.workspaceId)
    return { ok: true, settings }
  } catch (error) {
    return fail(error)
  }
}

export async function testAiConnectionAction(raw: unknown): Promise<
  { ok: true; model: string; preview: string } | { ok: false; error: string }
> {
  const auth = await requireOwner()
  if (!auth.ok) return auth

  const body = (raw ?? {}) as Record<string, unknown>
  const type = body.type

  try {
    if (type === 'builtin') {
      return await testConnection(auth.member.workspaceId, { type: 'builtin' })
    }
    if (type === 'provider' && typeof body.providerId === 'string') {
      return await testConnection(auth.member.workspaceId, {
        type: 'provider',
        providerId: body.providerId,
      })
    }
    if (type === 'draft') {
      const kind = aiProviderKindSchema.safeParse(body.kind)
      if (!kind.success) return { ok: false, error: 'Выберите провайдера' }
      if (typeof body.model !== 'string' || !body.model.trim()) {
        return { ok: false, error: 'Укажите имя модели' }
      }
      if (typeof body.apiKey !== 'string' || body.apiKey.length < 8) {
        return { ok: false, error: 'Укажите ключ API' }
      }
      return await testConnection(auth.member.workspaceId, {
        type: 'draft',
        kind: kind.data,
        model: body.model.trim(),
        baseUrl: typeof body.baseUrl === 'string' ? body.baseUrl : null,
        apiKey: body.apiKey,
      })
    }
    return { ok: false, error: 'Нечего проверять' }
  } catch (error) {
    return fail(error)
  }
}
