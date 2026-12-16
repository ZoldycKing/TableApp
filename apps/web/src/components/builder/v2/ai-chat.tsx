'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  BUILDER_AI_EXAMPLE_PROMPTS,
  type BuilderAiChatMessage,
  type BuilderAiOp,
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
import { builderAiChangeLines } from '@/lib/builder-ai/change-lines'
import { Button, Chip, EmptyState, Modal, Skeleton } from '@/components/ui'
import { ProtoIcon } from '../prototype/icons'
import styles from './ai-chat.module.css'

function enrichOps(ops: BuilderAiOp[], tables: readonly BuilderV2Table[]): BuilderAiOp[] {
  return ops.map(op => {
    if (!('tableId' in op) || !op.tableId) return op
    if ('tableName' in op && op.tableName) return op
    const table = tables.find(item => item.id === op.tableId)
    return table ? { ...op, tableName: table.name } : op
  })
}

function changeLines(proposal: BuilderAiProposal, tables: readonly BuilderV2Table[]) {
  if (proposal.kind !== 'change') return []
  return builderAiChangeLines({
    ...proposal,
    operations: enrichOps(proposal.operations, tables),
  })
}

function resizeComposer(node: HTMLTextAreaElement | null) {
  if (!node) return
  node.style.height = '0px'
  node.style.height = `${Math.min(160, Math.max(40, node.scrollHeight))}px`
}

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
  onApplied,
  onProposalSettled,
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
  /** После успешного применения (например закрыть шторку и показать тост). */
  onApplied?: () => void
  /** После применения или отклонения предложения (например отложить тур обучения). */
  onProposalSettled?: () => void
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
  const inputRef = useRef<HTMLTextAreaElement>(null)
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

  useEffect(() => {
    resizeComposer(inputRef.current)
  }, [text])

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
      onApplied?.()
      onProposalSettled?.()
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
      onProposalSettled?.()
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
    <aside
      className={styles.panel}
      data-area="ai"
      data-embedded={hideHeading ? 'true' : undefined}
      aria-label="ИИ-чат конструктора"
    >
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
                <ul className={styles.changeList}>
                  {changeLines(message.proposal, tables).map(line => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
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
            {message.role === 'assistant' && message.proposal?.kind === 'change' && message.proposalStatus === 'applied' ? (
              <div className={styles.proposal} data-state="applied">
                <div className={styles.proposalHead}>
                  <span className={styles.proposalCheck} aria-hidden>
                    <ProtoIcon name="check" size={14} />
                  </span>
                  <p className={styles.proposalTitle}>Применено</p>
                </div>
                <ul className={styles.changeList}>
                  {changeLines(message.proposal, tables).map(line => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                {lastAppliedId === message.id && canUndo ? (
                  <div className={styles.proposalActions}>
                    <Button size="sm" variant="ghost" onClick={onUndo}>Отменить</Button>
                  </div>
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
        <div className={styles.composerBox} data-ai-composer>
          <label className="sr-only" htmlFor="builder-ai-input">Сообщение ИИ</label>
          <textarea
            ref={inputRef}
            id="builder-ai-input"
            className={styles.composerInput}
            rows={1}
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
          />
          <div className={styles.composerToolbar}>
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
            <button
              type="submit"
              className={styles.send}
              aria-label="Отправить"
              disabled={!canEdit || !text.trim() || sending}
            >
              <ProtoIcon name="send" size={16} />
            </button>
          </div>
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
