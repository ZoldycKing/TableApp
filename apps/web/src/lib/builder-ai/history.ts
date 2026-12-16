import { and, asc, desc, eq, max } from 'drizzle-orm'
import { aiBuilderMessages, db } from '@tableapp/db'
import {
  builderAiProposalSchema,
  newId,
  type BuilderAiChatMessage,
  type BuilderAiProposal,
} from '@tableapp/schema'

const STATUS = new Set(['none', 'pending', 'applied', 'dismissed'])

function toPublic(row: typeof aiBuilderMessages.$inferSelect): BuilderAiChatMessage {
  let proposal: BuilderAiProposal | null = null
  if (row.proposal != null) {
    const parsed = builderAiProposalSchema.safeParse(row.proposal)
    proposal = parsed.success ? parsed.data : null
  }
  const status = STATUS.has(row.proposalStatus) ? row.proposalStatus as BuilderAiChatMessage['proposalStatus'] : 'none'
  return {
    id: row.id,
    role: row.role === 'assistant' ? 'assistant' : 'user',
    content: row.content,
    proposal,
    proposalStatus: proposal ? status : 'none',
    createdAt: row.createdAt.toISOString(),
  }
}

export async function loadBuilderAiHistory(
  workspaceId: string,
  appId: string,
  limit = 80,
): Promise<BuilderAiChatMessage[]> {
  const rows = await db
    .select()
    .from(aiBuilderMessages)
    .where(and(eq(aiBuilderMessages.workspaceId, workspaceId), eq(aiBuilderMessages.appId, appId)))
    .orderBy(desc(aiBuilderMessages.sequence))
    .limit(limit)
  return rows.reverse().map(toPublic)
}

async function nextSequence(appId: string): Promise<number> {
  const [row] = await db
    .select({ value: max(aiBuilderMessages.sequence) })
    .from(aiBuilderMessages)
    .where(eq(aiBuilderMessages.appId, appId))
  return (row?.value ?? 0) + 1
}

export async function appendBuilderAiMessage(input: {
  workspaceId: string
  appId: string
  role: 'user' | 'assistant'
  content: string
  proposal?: BuilderAiProposal | null
  proposalStatus?: BuilderAiChatMessage['proposalStatus']
}): Promise<BuilderAiChatMessage> {
  const id = newId('aiChat')
  const sequence = await nextSequence(input.appId)
  const proposal = input.proposal ?? null
  const proposalStatus = proposal
    ? (input.proposalStatus ?? (proposal.kind === 'change' ? 'pending' : 'none'))
    : 'none'
  await db.insert(aiBuilderMessages).values({
    id,
    workspaceId: input.workspaceId,
    appId: input.appId,
    role: input.role,
    content: input.content.slice(0, 8000),
    proposal,
    proposalStatus,
    sequence,
  })
  const [row] = await db.select().from(aiBuilderMessages).where(eq(aiBuilderMessages.id, id)).limit(1)
  return toPublic(row!)
}

export async function updateBuilderAiProposalStatus(
  workspaceId: string,
  appId: string,
  messageId: string,
  proposalStatus: BuilderAiChatMessage['proposalStatus'],
): Promise<BuilderAiChatMessage | null> {
  const [existing] = await db
    .select()
    .from(aiBuilderMessages)
    .where(and(
      eq(aiBuilderMessages.id, messageId),
      eq(aiBuilderMessages.workspaceId, workspaceId),
      eq(aiBuilderMessages.appId, appId),
    ))
    .limit(1)
  if (!existing) return null
  await db
    .update(aiBuilderMessages)
    .set({ proposalStatus })
    .where(eq(aiBuilderMessages.id, messageId))
  return toPublic({ ...existing, proposalStatus })
}

export async function listRecentAssistantContext(
  workspaceId: string,
  appId: string,
  limit = 12,
): Promise<{ role: 'user' | 'assistant'; content: string }[]> {
  const rows = await db
    .select({ role: aiBuilderMessages.role, content: aiBuilderMessages.content, sequence: aiBuilderMessages.sequence })
    .from(aiBuilderMessages)
    .where(and(eq(aiBuilderMessages.workspaceId, workspaceId), eq(aiBuilderMessages.appId, appId)))
    .orderBy(asc(aiBuilderMessages.sequence))
  return rows.slice(-limit).map(row => ({
    role: row.role === 'assistant' ? 'assistant' as const : 'user' as const,
    content: row.content,
  }))
}
