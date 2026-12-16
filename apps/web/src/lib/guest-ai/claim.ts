import { createHash } from 'node:crypto'
import { aiBuilderMessages, apps, db, guestAiDrafts } from '@tableapp/db'
import {
  buildFromCsv,
  buildFromRows,
  probeFile,
  readSheets,
} from '@tableapp/import'
import {
  builderAiProposalSchema,
  type BuilderAiProposal,
} from '@tableapp/schema'
import { readAppDefinition, validateAppV2Definition } from '@tableapp/schema/app-definition'
import { and, eq, isNull } from 'drizzle-orm'
import { lockAppSlugs, uniqueSlug } from '@/lib/app-slug'
import { appendBuilderAiMessage } from '@/lib/builder-ai/history'
import { loadBuilderV2Catalog, newBuilderV2App } from '@/lib/builder-v2'
import { prepareImportedBuilderApp } from '@/lib/builder-v2-import'
import { runSheetImport } from '@/lib/import-run'
import { writeRows } from '@/lib/row-mutations'
import type { Member } from '@/lib/session'
import { base64ToBytes, isSpreadsheetName } from './file'
import { hashClaimToken } from './security'

export type ClaimGuestDraftResult =
  | { ok: true; appId: string; alreadyClaimed: boolean }
  | { ok: false; error: string }

function claimAppId(workspaceId: string, draftId: string): string {
  return `app_${createHash('sha256').update(JSON.stringify([workspaceId, draftId, 'guest-ai'])).digest('hex').slice(0, 24)}`
}

function claimRunId(draftId: string): string {
  const suffix = createHash('sha256').update(`guest-run:${draftId}`).digest('hex').slice(0, 16)
  return `run_${suffix}`
}

async function materializeImport(draft: typeof guestAiDrafts.$inferSelect): Promise<
  | { ok: true; sheet: string; fields: ReturnType<typeof buildFromRows>['fields']; rows: ReturnType<typeof buildFromRows>['rows'] }
  | { ok: false; error: string }
> {
  if (!draft.fileContent || !draft.fileName) {
    return { ok: false, error: 'В черновике нет файла' }
  }
  const bytes = base64ToBytes(draft.fileContent)
  const probe = probeFile(bytes, draft.fileName)
  if (probe.fatal) return { ok: false, error: probe.fatal }

  if (!isSpreadsheetName(draft.fileName)) {
    const built = buildFromCsv(bytes)
    if (!built.fields.length) return { ok: false, error: 'В файле нет колонок' }
    const sheet = draft.fileName.replace(/\.[^.]+$/, '') || 'Таблица'
    return { ok: true, sheet, fields: built.fields, rows: built.rows }
  }

  const sheets = await readSheets(bytes)
  const gridSheet = sheets.find(sheet => sheet.grid.length && !sheet.info.blockers.length) ?? sheets[0]
  if (!gridSheet?.grid?.length) return { ok: false, error: 'Лист пуст' }
  if (gridSheet.info.blockers.length) {
    return { ok: false, error: 'Лист нельзя прочитать целиком — сохраните как CSV' }
  }
  const built = buildFromRows(gridSheet.grid)
  if (!built.fields.length) return { ok: false, error: 'В листе нет колонок' }
  return { ok: true, sheet: gridSheet.name || 'Лист1', fields: built.fields, rows: built.rows }
}

async function createBlankGuestApp(member: Member, draftId: string, name: string): Promise<{ ok: true; appId: string } | { ok: false; error: string }> {
  const appId = claimAppId(member.workspaceId, draftId)
  return writeRows(member.workspaceId, async ({ tx }) => {
    await lockAppSlugs(tx)
    const [existing] = await tx.select().from(apps).where(eq(apps.id, appId))
    if (existing) {
      const read = readAppDefinition(existing.draft)
      return existing.workspaceId === member.workspaceId && read.ok && read.formatVersion === 2
        ? { ok: true as const, appId: existing.id }
        : { ok: false as const, error: 'Не удалось открыть черновик приложения' }
    }
    const slug = await uniqueSlug(appId.replace('_', '-'), undefined, tx)
    const app = newBuilderV2App({
      id: appId,
      workspaceId: member.workspaceId,
      name: name.slice(0, 120) || 'Черновик с лендинга',
      slug,
      email: member.email,
    })
    const { catalog } = await loadBuilderV2Catalog(member.workspaceId, tx)
    const valid = validateAppV2Definition(app, catalog)
    if (!valid.ok) return { ok: false as const, error: valid.issues[0]!.message }
    await tx.insert(apps).values({
      id: app.id,
      workspaceId: app.workspaceId,
      name: app.name,
      slug,
      theme: app.theme,
      homeScreenId: app.homeScreenId,
      accessMode: 'allowlist',
      draft: app,
      published: null,
    })
    return { ok: true as const, appId: app.id }
  })
}

function parseProposal(value: unknown): BuilderAiProposal | null {
  if (value == null) return null
  const parsed = builderAiProposalSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

async function seedGuestChat(
  member: Member,
  appId: string,
  draft: typeof guestAiDrafts.$inferSelect,
): Promise<void> {
  const [any] = await db
    .select({ id: aiBuilderMessages.id })
    .from(aiBuilderMessages)
    .where(and(eq(aiBuilderMessages.appId, appId), eq(aiBuilderMessages.workspaceId, member.workspaceId)))
    .limit(1)
  if (any) return

  await appendBuilderAiMessage({
    workspaceId: member.workspaceId,
    appId,
    role: 'user',
    content: draft.text,
  })
  if (draft.assistantMessage) {
    await appendBuilderAiMessage({
      workspaceId: member.workspaceId,
      appId,
      role: 'assistant',
      content: draft.assistantMessage,
      proposal: parseProposal(draft.assistantProposal),
    })
  }
}

/**
 * После входа: импорт файла (если был), создание приложения-черновика,
 * посев истории ИИ-чата. Повторный claim того же черновика в том же пространстве
 * возвращает уже созданное приложение.
 */
export async function claimGuestAiDraft(input: {
  draftId: string
  claimToken: string
  member: Member
}): Promise<ClaimGuestDraftResult> {
  const draftId = input.draftId?.trim()
  const claimToken = input.claimToken?.trim()
  if (!draftId || !claimToken) return { ok: false, error: 'Не хватает данных черновика' }
  if (!/^gad_[a-z0-9]{12,32}$/i.test(draftId)) return { ok: false, error: 'Черновик не найден' }

  const [draft] = await db.select().from(guestAiDrafts).where(eq(guestAiDrafts.id, draftId)).limit(1)
  if (!draft) return { ok: false, error: 'Черновик не найден или уже истёк' }
  if (draft.expiresAt.getTime() < Date.now() && !draft.claimedAt) {
    return { ok: false, error: 'Срок черновика истёк. Отправьте запрос с лендинга снова' }
  }
  if (hashClaimToken(claimToken) !== draft.claimTokenHash) {
    return { ok: false, error: 'Ссылка недействительна' }
  }

  if (draft.claimedAppId && draft.claimedWorkspaceId === input.member.workspaceId) {
    await seedGuestChat(input.member, draft.claimedAppId, draft)
    return { ok: true, appId: draft.claimedAppId, alreadyClaimed: true }
  }
  if (draft.claimedAt) {
    return { ok: false, error: 'Этот черновик уже использован в другом пространстве' }
  }

  let appId: string

  if (draft.fileContent && draft.fileName) {
    const material = await materializeImport(draft)
    if (!material.ok) return material
    const runId = claimRunId(draftId)
    const imported = await runSheetImport(
      {
        runId,
        sheet: material.sheet,
        fields: material.fields,
        rows: material.rows,
        destination: { kind: 'new', name: material.sheet.slice(0, 120) },
      },
      { workspaceId: input.member.workspaceId, userId: input.member.userId },
    )
    if (!imported.ok) return { ok: false, error: imported.error }
    const prepared = await prepareImportedBuilderApp(runId, imported.tableId ?? undefined, input.member)
    if (!prepared.ok) return prepared
    appId = prepared.appId
  } else {
    const nameHint = draft.text.split(/[.!?\n]/u)[0]?.trim() || 'Черновик с лендинга'
    const created = await createBlankGuestApp(input.member, draftId, nameHint)
    if (!created.ok) return created
    appId = created.appId
  }

  await seedGuestChat(input.member, appId, draft)

  const marked = await db
    .update(guestAiDrafts)
    .set({
      claimedAt: new Date(),
      claimedWorkspaceId: input.member.workspaceId,
      claimedAppId: appId,
    })
    .where(and(eq(guestAiDrafts.id, draftId), isNull(guestAiDrafts.claimedAt)))
    .returning({ id: guestAiDrafts.id })

  if (!marked[0]) {
    const [again] = await db.select().from(guestAiDrafts).where(eq(guestAiDrafts.id, draftId)).limit(1)
    if (again?.claimedAppId && again.claimedWorkspaceId === input.member.workspaceId) {
      return { ok: true, appId: again.claimedAppId, alreadyClaimed: true }
    }
    return { ok: false, error: 'Черновик уже использован' }
  }

  return { ok: true, appId, alreadyClaimed: false }
}
