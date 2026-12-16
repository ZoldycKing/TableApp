import {
  NOTIFICATION_TEMPLATE_TOKENS,
  notificationTokenMarker,
  type NotificationTemplateToken,
} from '@tableapp/schema'
import { formatKopecks } from '@/lib/app-payments/amount'
import { formatRuDate, formatRuTime } from '@/components/ui/format'

export type TemplatePart =
  | { type: 'text'; text: string }
  | { type: 'token'; key: NotificationTemplateToken; label: string }

const TOKEN_LABEL = Object.fromEntries(
  NOTIFICATION_TEMPLATE_TOKENS.map(token => [token.key, token.label]),
) as Record<NotificationTemplateToken, string>

const TOKEN_RE = /\{\{(title|when|amount|client)\}\}/g

/** Разбор шаблона на текст и чипы. */
export function parseNotificationTemplate(value: string): TemplatePart[] {
  const parts: TemplatePart[] = []
  let last = 0
  for (const match of value.matchAll(TOKEN_RE)) {
    const index = match.index ?? 0
    if (index > last) parts.push({ type: 'text', text: value.slice(last, index) })
    const key = match[1] as NotificationTemplateToken
    parts.push({ type: 'token', key, label: TOKEN_LABEL[key] })
    last = index + match[0].length
  }
  if (last < value.length) parts.push({ type: 'text', text: value.slice(last) })
  return parts.length ? parts : [{ type: 'text', text: '' }]
}

/** Сериализация contenteditable → шаблон. */
export function serializeNotificationTemplate(root: ParentNode): string {
  let out = ''
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent ?? ''
      continue
    }
    if (!(node instanceof HTMLElement)) continue
    const key = node.dataset.token
    if (key && key in TOKEN_LABEL) {
      out += notificationTokenMarker(key)
      continue
    }
    out += serializeNotificationTemplate(node)
  }
  return out.slice(0, 2000)
}

export function insertNotificationToken(value: string, key: NotificationTemplateToken): string {
  const marker = notificationTokenMarker(key)
  if (value.includes(marker)) return value.slice(0, 2000)
  return `${value}${marker}`.slice(0, 2000)
}

export type TemplateContext = {
  title?: string | null
  when?: string | Date | null
  amountKopecks?: number | null
  client?: string | null
}

function formatWhen(value: string | Date | null | undefined): string {
  if (!value) return ''
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return ''
    const iso = value.toISOString()
    const date = formatRuDate(iso.slice(0, 10))
    const time = formatRuTime(iso.slice(11, 16))
    return time ? `${date}, ${time}` : date
  }
  const raw = String(value).trim()
  if (!raw) return ''
  // ISO datetime
  const dt = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/.exec(raw)
  if (dt) {
    const date = formatRuDate(dt[1]!)
    const time = formatRuTime(dt[2]!)
    return time ? `${date}, ${time}` : date
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return formatRuDate(raw) || raw
  return raw
}

/** Подстановка токенов в текст для отправки. */
export function renderNotificationTemplate(template: string, ctx: TemplateContext): string {
  const amount = ctx.amountKopecks != null && Number.isFinite(ctx.amountKopecks)
    ? formatKopecks(ctx.amountKopecks)
    : ''
  const map: Record<NotificationTemplateToken, string> = {
    title: (ctx.title ?? '').trim(),
    when: formatWhen(ctx.when),
    amount,
    client: (ctx.client ?? '').trim(),
  }
  return template.replace(TOKEN_RE, (_, key: NotificationTemplateToken) => map[key] ?? '')
}
