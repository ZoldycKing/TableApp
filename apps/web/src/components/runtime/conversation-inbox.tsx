'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { listConversationInboxAction } from '@/app/conversation-actions'
import { GENERAL_CONVERSATION_SELF, GENERAL_CONVERSATION_TABLE, MESSAGES_SCREEN, type ConversationInboxPage, type ConversationSummary } from '@/lib/conversation-types'
import { Badge, Button, Chip, EmptyState, formatRuDate, formatRuTime, Skeleton } from '@/components/ui'
import { ShellIcon } from '@/components/shell/icons'
import { ConversationPanel } from './conversation-panel'
import { Icon } from './icons'
import css from '../apps-workspace.module.css'

export { MESSAGES_SCREEN }
export type ConversationTarget = { slug: string; tableId: string; rowId: string }
export function parseConversationTarget(value: string | null): ConversationTarget | null {
  try {
    const target = JSON.parse(value ?? '') as ConversationTarget
    return target && [target.slug, target.tableId, target.rowId].every(item => typeof item === 'string' && item.length > 0 && item.length <= 200) ? target : null
  } catch { return null }
}
type Props = {
  slug?: string
  business?: boolean
  operator?: boolean
  appId?: string
  initialTarget?: ConversationTarget | null
  onOpenRecord?: (item: ConversationSummary) => void
  onAskQuestion?: () => void
  /** Owner /messages page already renders PageHeader; hide duplicate chrome copy. */
  hideIntro?: boolean
}
const time = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const day = formatRuDate(
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  )
  const clock = formatRuTime(
    `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
  )
  return day && clock ? `${day}, ${clock}` : day || clock
}
const reachesCursor = (cursor: string, boundary: string) => {
  const [sequence, id] = cursor.split('~'), [limit, limitId] = boundary.split('~')
  return Number(sequence) < Number(limit) || Number(sequence) === Number(limit) && id! <= limitId!
}
const mergeThreads = (previous: ConversationSummary[], incoming: ConversationSummary[]) => {
  const merged = new Map(previous.map(item => [item.id, item]))
  for (const item of incoming) merged.set(item.id, item)
  return [...merged.values()]
}
const wideInbox = () => {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try { return Boolean(window.matchMedia('(min-width: 740px)')?.matches) } catch { return false }
}

export function ConversationInbox({ slug, business = false, operator = false, appId, initialTarget = null, onOpenRecord, onAskQuestion, hideIntro = false }: Props) {
  const [page, setPage] = useState<ConversationInboxPage>({ items: [], next: null })
  const pageRef = useRef<ConversationInboxPage | null>(null)
  const customer = !business && !operator
  const [selected, setSelected] = useState<ConversationTarget | ConversationSummary | null>(initialTarget)
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const [unreadOnly, setUnreadOnly] = useState(false), [busy, setBusy] = useState(true), [error, setError] = useState<string | null>(null)
  const generation = useRef(0), requesting = useRef(false), userPicked = useRef(Boolean(initialTarget))
  const load = useCallback(async (before?: string) => {
    if (requesting.current) return
    requesting.current = true
    const snapshot = generation.current
    setBusy(true)
    try {
      const previous = pageRef.current
      let cursor = before, refreshed: ConversationInboxPage = { items: [], next: null }
      const visited = new Set<string>()
      do {
        const result = await listConversationInboxAction({ slug, appId, unreadOnly, before: cursor }, business)
        if (snapshot !== generation.current) return
        if (!result.ok) { pageRef.current = null; setPage({ items: [], next: null }); setSelected(null); setError(result.error); return }
        refreshed = { ...result.value, items: mergeThreads(refreshed.items, result.value.items) }
        // Revalidate the whole revealed range, including empty authorized pages.
        // This preserves older pages without retaining metadata after access is revoked.
        if (before || !previous || !refreshed.next || previous.next && reachesCursor(refreshed.next, previous.next)) break
        if (visited.has(refreshed.next)) throw new Error('Conversation pagination did not advance')
        visited.add(refreshed.next); cursor = refreshed.next
      } while (true)
      const next = before && previous ? { ...refreshed, items: mergeThreads(previous.items, refreshed.items) } : refreshed
      setError(null)
      pageRef.current = next; setPage(next)
      setSelected(current => {
        if (current && 'id' in current) return next.items.find(item => item.id === current.id) ?? null
        if (current) {
          const matched = next.items.find(item => item.slug === current.slug && item.tableId === current.tableId
            && (item.rowId === current.rowId || !business && current.tableId === GENERAL_CONVERSATION_TABLE && current.rowId === GENERAL_CONVERSATION_SELF))
          if (matched) return matched
        }
        // Desktop two-pane: open the newest thread so the right column is never empty.
        if (!before && !userPicked.current && !selectedRef.current && next.items[0] && wideInbox()) return next.items[0]
        return current
      })
    } catch {
      if (snapshot === generation.current) setError('Не удалось загрузить сообщения. Попробуйте ещё раз.')
    } finally { if (snapshot === generation.current) { setBusy(false); requesting.current = false } }
  }, [slug, business, appId, unreadOnly])
  const loadRef = useRef(load); loadRef.current = load
  const targetKey = initialTarget ? `${initialTarget.slug}:${initialTarget.tableId}:${initialTarget.rowId}` : ''
  // Moving between a record shortcut and the top-level tab must not retain another dialog.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { userPicked.current = Boolean(initialTarget); setSelected(initialTarget) }, [targetKey])
  useEffect(() => {
    generation.current += 1; requesting.current = false
    pageRef.current = null; setPage({ items: [], next: null }); setSelected(initialTarget); setError(null)
    userPicked.current = Boolean(initialTarget)
    void loadRef.current()
    const refresh = () => { if (document.visibilityState === 'visible') void loadRef.current() }
    const timer = window.setInterval(refresh, 15000)
    window.addEventListener('tableapp:messages-read', refresh)
    return () => { generation.current += 1; window.clearInterval(timer); window.removeEventListener('tableapp:messages-read', refresh) }
    // The target is navigation state, not a reason to reset polling or pagination.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, business, operator, appId, unreadOnly])
  const item = page.items.find(item => item.slug === selected?.slug && item.tableId === selected?.tableId
    && (item.rowId === selected?.rowId || !business && selected?.tableId === GENERAL_CONVERSATION_TABLE && selected.rowId === GENERAL_CONVERSATION_SELF))
    ?? (selected && 'id' in selected ? selected : undefined)
  const general = selected?.tableId === GENERAL_CONVERSATION_TABLE
  const threadOpen = Boolean(selected)
  const pick = (thread: ConversationSummary) => { userPicked.current = true; setSelected(thread) }
  const clear = () => { userPicked.current = true; setSelected(null) }
  const metaLine = (thread: ConversationSummary) => {
    const when = time(thread.lastAt)
    const who = thread.lastAuthor?.trim()
    return [who, when].filter(Boolean).join(' · ') + (thread.closed ? ' · Завершено' : '')
  }
  const emptyHint = page.next
    ? 'На этой странице доступных диалогов нет. Откройте следующие диалоги.'
    : unreadOnly
      ? 'Новые сообщения появятся здесь, когда клиенты напишут.'
      : !customer
        ? 'Они появятся, когда клиент задаст вопрос или начнётся переписка по заказу или записи.'
        : onAskQuestion
          ? 'Вы можете задать вопрос бизнесу — оформлять заказ или запись для этого не нужно.'
          : 'Здесь появятся ваши переписки.'
  const listChrome = (
    <div className={`${css.inboxChrome} ${threadOpen ? css.inboxChromeHidden : ''}`}>
      {hideIntro ? null : (
        <p className={css.hint}>
          {business
            ? 'Вопросы клиентов и переписка по заказам во всех приложениях пространства.'
            : operator
              ? 'Вопросы клиентов и переписка по заказам и записям, к которым у вас есть доступ.'
              : 'Вопросы бизнесу и переписка по вашим заказам и записям.'}
        </p>
      )}
      <div className={css.inboxToolbar}>
        <h2 className={css.inboxListTitle}>Диалоги</h2>
        <div className={css.inboxActs}>
          {customer && onAskQuestion ? (
            <Button type="button" size="sm" onClick={onAskQuestion}>Задать вопрос</Button>
          ) : null}
          <Chip pressed={unreadOnly} onPressed={setUnreadOnly} tone={unreadOnly ? 'info' : 'neutral'}>
            Только непрочитанные
          </Chip>
        </div>
      </div>
    </div>
  )
  return (
    <div className={`${css.inboxRoot} ${threadOpen ? css.inboxRootOpen : ''}`}>
      {listChrome}
      {error ? (
        <div className={css.inboxError}>
          <p role="alert" className={css.alert}>{error}</p>
          <button type="button" onClick={() => void load()} className={css.textLinkButton}>Попробовать ещё раз</button>
        </div>
      ) : null}
      <div className={`${css.inboxGrid} ${page.items.length || selected ? css.inboxGridSplit : ''}`}>
        <nav aria-label="Диалоги" className={`${css.inboxNav} ${selected ? css.inboxNavHidden : ''}`}>
          {page.items.length ? (
            <ul className={css.panelList}>
              {page.items.map(thread => (
                <li key={thread.id}>
                  <button
                    type="button"
                    onClick={() => pick(thread)}
                    aria-current={thread.id === item?.id ? 'true' : undefined}
                    className={`${css.inboxThread} ${thread.id === item?.id ? css.inboxThreadActive : ''}`}
                  >
                    {customer ? (
                      <>
                        <div className={css.inboxThreadTop}>
                          <span className={css.panelName}>{thread.title}</span>
                          {thread.unread ? (
                            <span aria-label={`Непрочитанных сообщений: ${thread.unread}`} className={css.inboxUnread}>{thread.unread}</span>
                          ) : null}
                        </div>
                        {thread.statusLabel ? <Badge tone="info">{thread.statusLabel}</Badge> : null}
                        <p className={css.inboxPreview}>{thread.preview}</p>
                        <p className={css.panelMeta}>{metaLine(thread)}</p>
                      </>
                    ) : (
                      <>
                        <div className={css.inboxThreadTop}>
                          <span className={css.panelName}>{thread.customer}</span>
                          {thread.unread ? (
                            <span aria-label={`Непрочитанных сообщений: ${thread.unread}`} className={css.inboxUnread}>{thread.unread}</span>
                          ) : null}
                        </div>
                        <div className={css.inboxThreadTitle}>
                          <p className={css.inboxTitleText}>{thread.title}</p>
                          {thread.statusLabel ? <Badge tone="info">{thread.statusLabel}</Badge> : null}
                        </div>
                        <p className={css.inboxPreview}>{thread.preview}</p>
                        <p className={css.panelMeta}>{metaLine(thread)}</p>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {busy && !page.items.length ? (
            <div role="status" className={css.skeletonList}>
              <span className={css.srOnly}>Загружаем диалоги…</span>
              {[0, 1, 2].map(index => (
                <div key={index} aria-hidden className={css.skeletonRow}>
                  <div className={css.skeletonCopy}>
                    <Skeleton height={16} width="42%" />
                    <Skeleton height={12} width="68%" />
                  </div>
                </div>
              ))}
            </div>
          ) : !page.items.length && !error ? (
            <div className={css.inboxEmptyCard}>
              <EmptyState
                icon={<ShellIcon name="chat" className="size-[18px]" />}
                title={unreadOnly ? 'Непрочитанных нет' : 'Диалогов пока нет'}
                hint={emptyHint}
              />
            </div>
          ) : null}
          {page.next ? (
            <button type="button" disabled={busy} onClick={() => void load(page.next!)} className={css.textLinkButton}>
              Следующие диалоги
            </button>
          ) : null}
        </nav>
        <div className={`${css.inboxDetail} ${selected ? css.inboxDetailOpen : ''}`}>
          {selected ? (
            <>
              <div className={css.inboxDetailHead}>
                <button type="button" onClick={clear} className={css.inboxBack}>
                  <Icon name="back" className="size-4" />
                  Все диалоги
                </button>
                {item && (!general || !customer) ? (
                  <div className={css.inboxContext}>
                    <p className={css.panelName}>{item.title}</p>
                    {item.statusLabel ? <Badge tone="info">{item.statusLabel}</Badge> : null}
                    {!customer ? <p className={css.panelMeta}>{item.customer}</p> : null}
                    {!general ? (
                      onOpenRecord ? (
                        <button type="button" onClick={() => onOpenRecord(item)} className={css.textLinkButton}>Открыть запись</button>
                      ) : (
                        <a href={`/t/${encodeURIComponent(item.tableId)}?r=${encodeURIComponent(item.rowId)}`} className={css.textLink}>Открыть запись</a>
                      )
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className={css.inboxPanel}>
                <ConversationPanel key={`${selected.slug}:${selected.tableId}:${selected.rowId}:${business}`} {...selected} configured business={business} showContext={!item} fill />
              </div>
            </>
          ) : page.items.length ? (
            <EmptyState title="Выберите диалог" hint="Выберите диалог, чтобы прочитать сообщения или ответить." />
          ) : null}
        </div>
      </div>
    </div>
  )
}
