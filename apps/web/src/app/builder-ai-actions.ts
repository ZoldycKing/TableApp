'use server'

import { apps, db } from '@tableapp/db'
import {
  builderAiProposalSchema,
  type BuilderAiChatMessage,
  type BuilderAiProposal,
} from '@tableapp/schema'
import { appV2Schema, type AppV2 } from '@tableapp/schema/app-v2'
import { and, eq } from 'drizzle-orm'
import { authorizeApp } from '@/lib/authorize'
import { canEdit } from '@/lib/session'
import { loadBuilderV2Catalog } from '@/lib/builder-v2'
import { runBuilderAiTurn } from '@/lib/builder-ai/chat'
import {
  appendBuilderAiMessage,
  loadBuilderAiHistory,
  updateBuilderAiProposalStatus,
} from '@/lib/builder-ai/history'
import { createFieldAction } from '@/app/field-actions'

async function requireEditor(appId: string) {
  const auth = await authorizeApp(appId)
  if (!auth.ok) return auth
  if (!canEdit(auth.member)) return { ok: false as const, error: 'Нужны права редактора' }
  return auth
}

export async function reloadBuilderTablesAction(
  appId: string,
): Promise<{ ok: true; tables: Awaited<ReturnType<typeof loadBuilderV2Catalog>>['tables'] } | { ok: false; error: string }> {
  const auth = await authorizeApp(appId, false)
  if (!auth.ok) return auth
  try {
    const { tables } = await loadBuilderV2Catalog(auth.member.workspaceId)
    return { ok: true, tables }
  } catch {
    return { ok: false, error: 'Не удалось обновить таблицы' }
  }
}

export async function loadBuilderAiHistoryAction(
  appId: string,
): Promise<{ ok: true; messages: BuilderAiChatMessage[] } | { ok: false; error: string }> {
  const auth = await authorizeApp(appId, false)
  if (!auth.ok) return auth
  try {
    const messages = await loadBuilderAiHistory(auth.member.workspaceId, appId)
    return { ok: true, messages }
  } catch {
    return { ok: false, error: 'Не удалось загрузить историю чата' }
  }
}

export async function sendBuilderAiMessageAction(input: {
  appId: string
  text: string
  app: unknown
}): Promise<
  | { ok: true; user: BuilderAiChatMessage; assistant: BuilderAiChatMessage }
  | { ok: false; error: string }
> {
  const auth = await requireEditor(input.appId)
  if (!auth.ok) return auth
  const text = typeof input.text === 'string' ? input.text.trim() : ''
  if (!text || text.length > 4000) return { ok: false, error: 'Введите сообщение' }

  const parsedApp = appV2Schema.safeParse(input.app)
  if (!parsedApp.success) return { ok: false, error: 'Черновик приложения устарел — обновите страницу' }

  const [owned] = await db
    .select({ id: apps.id })
    .from(apps)
    .where(and(eq(apps.id, input.appId), eq(apps.workspaceId, auth.member.workspaceId)))
    .limit(1)
  if (!owned) return { ok: false, error: 'Приложение не найдено' }

  const { tables } = await loadBuilderV2Catalog(auth.member.workspaceId)
  const user = await appendBuilderAiMessage({
    workspaceId: auth.member.workspaceId,
    appId: input.appId,
    role: 'user',
    content: text,
  })

  const turn = await runBuilderAiTurn({
    workspaceId: auth.member.workspaceId,
    appId: input.appId,
    app: parsedApp.data,
    tables,
    userText: text,
  })

  if (!turn.ok) {
    const assistant = await appendBuilderAiMessage({
      workspaceId: auth.member.workspaceId,
      appId: input.appId,
      role: 'assistant',
      content: turn.error,
    })
    return { ok: true, user, assistant }
  }

  const assistant = await appendBuilderAiMessage({
    workspaceId: auth.member.workspaceId,
    appId: input.appId,
    role: 'assistant',
    content: turn.reply.message,
    proposal: turn.reply.proposal ?? null,
  })
  return { ok: true, user, assistant }
}

export async function setBuilderAiProposalStatusAction(input: {
  appId: string
  messageId: string
  status: 'applied' | 'dismissed' | 'pending'
}): Promise<{ ok: true; message: BuilderAiChatMessage } | { ok: false; error: string }> {
  const auth = await requireEditor(input.appId)
  if (!auth.ok) return auth
  const message = await updateBuilderAiProposalStatus(
    auth.member.workspaceId,
    input.appId,
    input.messageId,
    input.status,
  )
  if (!message) return { ok: false, error: 'Сообщение не найдено' }
  return { ok: true, message }
}

/** Создаёт поля из предложения (до применения операций к AppV2). */
export async function applyBuilderAiFieldsAction(input: {
  appId: string
  fields: { tableId: string; fieldName: string; fieldType: string }[]
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const auth = await requireEditor(input.appId)
  if (!auth.ok) return auth
  for (const field of input.fields) {
    if (!field.tableId || !field.fieldName) continue
    const type = (field.fieldType || 'text') as Parameters<typeof createFieldAction>[1]['type']
    const result = await createFieldAction(field.tableId, {
      name: field.fieldName,
      type,
      options: {},
    })
    if (!result.ok) return result
  }
  return { ok: true }
}

export async function validateBuilderAiProposalAction(input: {
  proposal: unknown
}): Promise<{ ok: true; proposal: BuilderAiProposal } | { ok: false; error: string }> {
  const parsed = builderAiProposalSchema.safeParse(input.proposal)
  if (!parsed.success) return { ok: false, error: 'Предложение повреждено' }
  return { ok: true, proposal: parsed.data }
}

export type { AppV2 }
