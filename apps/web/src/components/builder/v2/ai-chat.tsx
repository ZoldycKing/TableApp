'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  BUILDER_AI_EXAMPLE_PROMPTS,
  type BuilderAiChatMessage,
  type BuilderAiProposal,
} from '@tableapp/schema'
import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import {
  applyBuilderAiFieldsAction,
  loadBuilderAiHistoryAction,
  sendBuilderAiMessageAction,
  setBuilderAiProposalStatusAction,
} from '@/app/builder-ai-actions'
import { applyBuilderAiProposal, collectBuilderAiFields } from '@/lib/builder-ai/apply'
import { Button, Chip, EmptyState, Modal, Skeleton } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import styles from './ai-chat.module.css'

export function BuilderAiChat({
  app,
  tables,
  canEdit,
  onClose,
  onApply,
  onUndo,
  canUndo,
  onTablesMaybeChanged,
  hideHeading = false,
}: {
  app: AppV2
  tables: readonly BuilderV2Table[]
  canEdit: boolean
  onClose: () => void
  onApply: (next: AppV2) => boolean
  onUndo: () => void
  canUndo: boolean
  onTablesMaybeChanged: () => Promise<readonly BuilderV2Table[]>
  /** В шторке заголовок уже у Modal — не дублируем. */
  hideHeading?: boolean
}) {
  const [messages, setMessages] = useState<BuilderAiChatMessage[]>([])
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [attachOpen, setAttachOpen] = useState(false)
  const [lastAppliedId, setLastAppliedId] = useState<string | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const loaded = useRef(false)

  useEffect(() => {
    if (loaded.current) return
    loaded.current = true
    void loadBuilderAiHistoryAction(app.id).then(result => {
      setLoading(false)
      if (result.ok) setMessages(result.messages)
      else setError(result.error)
    })
  }, [app.id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' })
  }, [messages, sending])

  const send = async (value: string) => {
    const trimmed = value.trim()
    if (!trimmed || !canEdit || sending) return
    setSending(true)
    setError('')
    setText('')
    const result = await sendBuilderAiMessageAction({ appId: app.id, text: trimmed, app })
    setSending(false)
    if (!result.ok) {
      setError(result.error)
      setText(trimmed)
      return
    }
    setMessages(current => {
      const withoutDup = current.filter(item => item.id !== result.user.id && item.id !== result.assistant.id)
      return [...withoutDup, result.user, result.assistant]
    })
  }

  const applyProposal = async (message: BuilderAiChatMessage) => {
    if (!message.proposal || message.proposal.kind !== 'change' || !canEdit) return
    setApplyingId(message.id)
    setError('')
    let currentTables = tables
    const pendingFields = collectBuilderAiFields(message.proposal, currentTables)
    if (pendingFields.length) {
      const fields = await applyBuilderAiFieldsAction({ appId: app.id, fields: pendingFields })
      if (!fields.ok) {
        setApplyingId(null)
        setError(fields.error)
        return
      }
      currentTables = await onTablesMaybeChanged()
    }
    const applied = applyBuilderAiProposal(app, currentTables, message.proposal)
    if (!applied.ok) {
      setApplyingId(null)
      setError(applied.error)
      return
    }
    if (!onApply(applied.app)) {
      setApplyingId(null)
      setError('Не удалось сохранить предложение в черновик')
      return
    }
    const status = await setBuilderAiProposalStatusAction({
      appId: app.id,
      messageId: message.id,
      status: 'applied',
    })
    setApplyingId(null)
    if (status.ok) {
      setMessages(current => current.map(item => item.id === message.id ? status.message : item))
      setLastAppliedId(message.id)
    }
  }

  const dismissProposal = async (message: BuilderAiChatMessage) => {
    const status = await setBuilderAiProposalStatusAction({
      appId: app.id,
      messageId: message.id,
      status: 'dismissed',
    })
    if (status.ok) {
      setMessages(current => current.map(item => item.id === message.id ? status.message : item))
    }
  }

  const attachTable = (table: BuilderV2Table) => {
    setAttachOpen(false)
    void send(`Прикрепил таблицу «${table.name}». Предложи экраны на её основе.`)
  }

  const chipsFor = (proposal: BuilderAiProposal | null) => {
    if (!proposal || proposal.kind !== 'clarify') return []
    return proposal.chips
  }

  return (
    <aside className={styles.panel} data-area="ai" aria-label="ИИ-чат конструктора">
      {hideHeading ? null : (
        <div className={styles.heading}>
          <h2>ИИ-помощник</h2>
          <button type="button" className={styles.close} aria-label="Закрыть чат" onClick={onClose}>
            <ProtoIcon name="close" size={16} />
          </button>
        </div>
      )}

      <div className={styles.body}>
        {loading ? (
          <>
            <Skeleton height={72} />
            <Skeleton height={48} />
            <Skeleton height={48} />
          </>
        ) : null}

        {!loading && !messages.length ? (
          <div className={styles.empty}>
            <EmptyState
              title="Опишите приложение"
              hint="Напишите, что нужно собрать, или выберите пример. Можно прикрепить таблицу."
            />
            <div className={styles.examples}>
              {BUILDER_AI_EXAMPLE_PROMPTS.map(prompt => (
                <button
                  type="button"
                  key={prompt}
                  className={styles.example}
                  disabled={!canEdit || sending}
                  onClick={() => void send(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {messages.map(message => (
          <div key={message.id} className={styles.bubble} data-role={message.role}>
            <div className={styles.bubbleText}>{message.content}</div>
            {message.role === 'assistant' && chipsFor(message.proposal).length ? (
              <div className={styles.chips}>
                {chipsFor(message.proposal).map(chip => (
                  <Chip
                    key={chip}
                    disabled={!canEdit || sending}
                    onPressed={() => {
                      if (chip === 'Загрузить таблицу') {
                        setAttachOpen(true)
                        return
                      }
                      void send(chip)
                    }}
                  >
                    {chip}
                  </Chip>
                ))}
              </div>
            ) : null}
            {message.role === 'assistant' && message.proposal?.kind === 'change' && message.proposalStatus === 'pending' ? (
              <div className={styles.proposal}>
                <p className={styles.proposalLabel}>Предложение</p>
                <p className={styles.proposalSummary}>{message.proposal.summary}</p>
                <div className={styles.proposalActions}>
                  <Button
                    size="sm"
                    loading={applyingId === message.id}
                    disabled={!canEdit}
                    onClick={() => void applyProposal(message)}
                  >
                    Применить
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!canEdit || applyingId === message.id}
                    onClick={() => {
                      setText(message.proposal?.kind === 'change' ? `Измени так: ${message.proposal.summary}` : '')
                      void dismissProposal(message)
                    }}
                  >
                    Изменить
                  </Button>
                </div>
              </div>
            ) : null}
            {message.role === 'assistant' && message.proposalStatus === 'applied' ? (
              <div className={styles.applied}>
                <span>Применено</span>
                {lastAppliedId === message.id && canUndo ? (
                  <Button size="sm" variant="ghost" onClick={onUndo}>Отменить</Button>
                ) : null}
              </div>
            ) : null}
          </div>
        ))}

        {sending ? (
          <div className={styles.typing} aria-live="polite">
            <span className={styles.typingDots} aria-hidden><span /><span /><span /></span>
            Думаю…
          </div>
        ) : null}
        <div ref={bottomRef} />
      </div>

      {error ? <p className={styles.error} role="alert">{error}</p> : null}

      <form
        className={styles.composer}
        onSubmit={event => {
          event.preventDefault()
          void send(text)
        }}
      >
        <div className={styles.composerRow}>
          <button
            type="button"
            className={styles.attach}
            aria-label="Прикрепить таблицу"
            title="Прикрепить таблицу"
            disabled={!canEdit || sending}
            onClick={() => setAttachOpen(true)}
          >
            <ProtoIcon name="table" size={18} />
          </button>
          <label className="sr-only" htmlFor="builder-ai-input">Сообщение ИИ</label>
          <textarea
            id="builder-ai-input"
            rows={2}
            value={text}
            disabled={!canEdit || sending}
            placeholder={canEdit ? 'Опишите, что сделать…' : 'Нужны права редактора'}
            onChange={event => setText(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                void send(text)
              }
            }}
            style={{
              flex: 1,
              minWidth: 0,
              resize: 'none',
              border: 0,
              borderRadius: 10,
              padding: '9px 12px',
              background: 'var(--pn-elevated)',
              boxShadow: 'inset 0 0 0 1px var(--pn-ln)',
              color: 'var(--pn-ink)',
              fontSize: 14,
              fontFamily: 'inherit',
            }}
          />
          <Button type="submit" size="sm" disabled={!canEdit || !text.trim()} loading={sending}>
            Отправить
          </Button>
        </div>
      </form>

      <Modal title="Прикрепить таблицу" open={attachOpen} onClose={() => setAttachOpen(false)} sheet>
        {tables.length ? (
          <div className={styles.tableList}>
            {tables.map(table => (
              <button type="button" key={table.id} className={styles.tableItem} onClick={() => attachTable(table)}>
                <ProtoIcon name="table" size={18} />
                <span>
                  <strong>{table.name}</strong>
                  <small> · {table.fields.length} полей</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState
            title="Пока нет таблиц"
            hint="Загрузите таблицу — затем вернитесь в чат и опишите приложение."
            action={<Link className={styles.importLink} href="/import" prefetch={false}>Перейти к загрузке</Link>}
          />
        )}
        {tables.length ? (
          <Link className={styles.importLink} href="/import" prefetch={false}>Загрузить новую таблицу</Link>
        ) : null}
      </Modal>
    </aside>
  )
}
