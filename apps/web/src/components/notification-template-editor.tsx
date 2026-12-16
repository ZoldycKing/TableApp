'use client'

import { useEffect, useId, useRef, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import {
  NOTIFICATION_TEMPLATE_TOKENS,
  type NotificationTemplateToken,
} from '@tableapp/schema'
import {
  insertNotificationToken,
  parseNotificationTemplate,
  serializeNotificationTemplate,
} from '@/lib/notifications/template'
import css from './notification-template-editor.module.css'

function TokenChip({ tokenKey, label }: { tokenKey: string; label: string }) {
  return (
    <span
      className={css.chip}
      contentEditable={false}
      data-token={tokenKey}
      aria-label={`Переменная: ${label}`}
    >
      {label}
    </span>
  )
}

/** Одно поле шаблона с инлайн-чипами полей записи. */
export function NotificationTemplateEditor({
  value,
  onChange,
  label = 'Текст сообщения',
}: {
  value: string
  onChange: (next: string) => void
  label?: string
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const hintId = useId()
  const used = new Set(
    parseNotificationTemplate(value)
      .filter((part): part is { type: 'token'; key: NotificationTemplateToken; label: string } => part.type === 'token')
      .map(part => part.key),
  )

  useEffect(() => {
    const root = editorRef.current
    if (!root) return
    if (serializeNotificationTemplate(root) === value) return
    root.replaceChildren()
    for (const part of parseNotificationTemplate(value)) {
      if (part.type === 'text') root.append(document.createTextNode(part.text))
      else {
        const chip = document.createElement('span')
        chip.className = css.chip ?? ''
        chip.contentEditable = 'false'
        chip.dataset.token = part.key
        chip.setAttribute('aria-label', `Переменная: ${part.label}`)
        chip.textContent = part.label
        root.append(chip)
      }
    }
  }, [value])

  const emit = () => {
    const root = editorRef.current
    if (!root) return
    onChange(serializeNotificationTemplate(root))
  }

  const insertToken = (key: NotificationTemplateToken) => {
    if (used.has(key)) return
    const meta = NOTIFICATION_TEMPLATE_TOKENS.find(token => token.key === key)
    if (!meta) return
    const root = editorRef.current
    if (!root) {
      onChange(insertNotificationToken(value, key))
      return
    }
    root.focus()
    const selection = window.getSelection()
    const chip = document.createElement('span')
    chip.className = css.chip ?? ''
    chip.contentEditable = 'false'
    chip.dataset.token = key
    chip.setAttribute('aria-label', `Переменная: ${meta.label}`)
    chip.textContent = meta.label
    if (selection && selection.rangeCount && root.contains(selection.anchorNode)) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(chip)
      range.setStartAfter(chip)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    } else {
      root.append(chip)
    }
    onChange(serializeNotificationTemplate(root))
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
  }

  return (
    <div className={css.root}>
      <span className={css.label} id={labelId}>{label}</span>
      <div className={css.field}>
        <div
          ref={editorRef}
          className={css.editor}
          role="textbox"
          contentEditable
          suppressContentEditableWarning
          aria-labelledby={labelId}
          aria-describedby={hintId}
          aria-multiline="false"
          data-placeholder="Текст уведомления"
          onInput={emit}
          onBlur={emit}
          onKeyDown={onKeyDown}
        >
          {parseNotificationTemplate(value).map((part, index) => (
            part.type === 'token'
              ? <TokenChip key={`${part.key}-${index}`} tokenKey={part.key} label={part.label} />
              : <span key={`text-${index}`}>{part.text}</span>
          ))}
        </div>
        <div className={css.inserts}>
          {NOTIFICATION_TEMPLATE_TOKENS.map(token => (
            <button
              key={token.key}
              type="button"
              className={css.insert}
              disabled={used.has(token.key)}
              aria-label={`Вставить поле «${token.label}»`}
              title={token.label}
              onMouseDown={event => event.preventDefault()}
              onClick={() => insertToken(token.key)}
            >
              + {token.label}
            </button>
          ))}
        </div>
      </div>
      <p className={css.hint} id={hintId}>
        Вставьте поля записи чипами. В сообщении подставятся значения из записи.
      </p>
    </div>
  )
}
