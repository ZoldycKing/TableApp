import {
  appNotificationChannels,
  db,
  users,
  workspaces,
} from '@tableapp/db'
import { eq } from 'drizzle-orm'
import {
  aiSecretsReady,
  decryptSecret,
  encryptSecret,
  secretHint,
} from '@/lib/ai/encrypt'
import { deliver } from '@/lib/mail/transport'
import type { NotificationChannel } from '@tableapp/schema'
import type { Transaction } from '@/lib/db-transaction'

export type ChannelSendResult =
  | { ok: true }
  | { ok: false; error: string; retryable: boolean }

function maskRecipient(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return '—'
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@')
    if (!domain) return '••••'
    const head = local!.slice(0, Math.min(2, local!.length))
    return `${head}•••@${domain}`
  }
  if (trimmed.length <= 4) return '••••'
  return `•••${trimmed.slice(-4)}`
}

export async function loadOwnerEmail(workspaceId: string): Promise<string | null> {
  const [row] = await db
    .select({ email: users.email })
    .from(workspaces)
    .innerJoin(users, eq(users.id, workspaces.ownerId))
    .where(eq(workspaces.id, workspaceId))
    .limit(1)
  return row?.email ?? null
}

export async function sendEmailNotification(input: {
  to: string
  subject: string
  text: string
}): Promise<ChannelSendResult> {
  const outcome = await deliver({
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: `<p>${input.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`,
  })
  if (outcome.ok) return { ok: true }
  const failure = outcome.failure
  let detail = 'Не удалось отправить письмо'
  if (failure.kind === 'not_configured') detail = 'Почта не настроена'
  else if (failure.kind === 'auth' || failure.kind === 'connection' || failure.kind === 'rejected' || failure.kind === 'unknown') {
    detail = failure.detail
  }
  return {
    ok: false,
    error: detail,
    retryable: failure.kind === 'connection' || failure.kind === 'unknown',
  }
}

export async function sendTelegramNotification(input: {
  botToken: string
  chatId: string
  text: string
}): Promise<ChannelSendResult> {
  const url = `https://api.telegram.org/bot${input.botToken}/sendMessage`
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: input.chatId,
        text: input.text.slice(0, 4000),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8_000),
    })
    if (!response.ok) {
      const body = await response.text().catch(() => '')
      // Не логируем токен; тело ответа Telegram без секрета.
      const retryable = response.status >= 500 || response.status === 429
      return {
        ok: false,
        error: body ? `Telegram: ${response.status}` : `Telegram: ${response.status}`,
        retryable,
      }
    }
    return { ok: true }
  } catch {
    return { ok: false, error: 'Не удалось связаться с Telegram', retryable: true }
  }
}

export async function resolveChannelCredentials(
  appId: string,
  workspaceId: string,
  channel: NotificationChannel,
  connection: Transaction | typeof db = db,
): Promise<
  | { ok: true; email?: { to: string }; telegram?: { botToken: string; chatId: string }; recipientHint: string }
  | { ok: false; error: string }
> {
  const [row] = await connection
    .select()
    .from(appNotificationChannels)
    .where(eq(appNotificationChannels.appId, appId))
    .limit(1)

  if (channel === 'email') {
    if (!row?.emailEnabled) return { ok: false, error: 'Канал Email не подключён' }
    const ownerEmail = await loadOwnerEmail(workspaceId)
    if (!ownerEmail) return { ok: false, error: 'Нет email владельца' }
    return { ok: true, email: { to: ownerEmail }, recipientHint: maskRecipient(ownerEmail) }
  }

  if (!row?.telegramEnabled) return { ok: false, error: 'Канал Telegram не подключён' }
  if (!row.telegramBotTokenCipher || !row.telegramChatId) {
    return { ok: false, error: 'Telegram не настроен' }
  }
  if (!aiSecretsReady()) return { ok: false, error: 'Шифрование секретов недоступно' }
  let botToken: string
  try {
    botToken = decryptSecret(row.telegramBotTokenCipher)
  } catch {
    return { ok: false, error: 'Не удалось прочитать токен Telegram' }
  }
  return {
    ok: true,
    telegram: { botToken, chatId: row.telegramChatId },
    recipientHint: maskRecipient(row.telegramChatId),
  }
}

export function encryptTelegramToken(token: string): { cipher: string; hint: string } {
  return { cipher: encryptSecret(token), hint: secretHint(token) }
}

export { maskRecipient, aiSecretsReady }
