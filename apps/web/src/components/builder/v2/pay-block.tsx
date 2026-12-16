'use client'

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import Link from 'next/link'
import {
  APP_PAYMENT_ROW_STATUS_LABELS,
  type AppPaymentMode,
  type AppPaymentRowStatus,
} from '@tableapp/schema'
import type { AppV2Node } from '@tableapp/schema/app-v2'
import { startRecordAppPaymentAction } from '@/app/app-payment-actions'
import { Select, TextField, useToast } from '@/components/ui'
import type { BuilderV2Table } from '@/lib/builder-v2'
import {
  formatKopecks,
  renderPayDescription,
  resolveAmountKopecks,
  resolveCharge,
} from '@/lib/app-payments/amount'
import {
  insertPayTitleToken,
  parsePayDescription,
  payDescriptionHasTitle,
  serializePayDescription,
} from './pay-description'
import { builderV2StatusTone } from './record-presentation'
import css from './pay-block.module.css'
import viewCss from './view.module.css'
import styles from '../prototype/prototype.module.css'

type PayNode = Extract<AppV2Node, { type: 'pay' }>

const SAMPLE_TITLE = 'Стрижка'
const SAMPLE_AMOUNT_RUBLES = 1500

const MODE_OPTIONS: { value: AppPaymentMode; label: string }[] = [
  { value: 'full', label: 'Полная оплата' },
  { value: 'prepay_percent', label: 'Предоплата, %' },
  { value: 'prepay_fixed', label: 'Предоплата, ₽' },
]

export function payStatusTone(status: AppPaymentRowStatus | null): string {
  if (!status || status === 'unpaid') return 'neutral'
  if (status === 'paid') return 'mint'
  if (status === 'pending' || status === 'prepaid') return 'amber'
  if (status === 'canceled' || status === 'refunded') return 'rose'
  return builderV2StatusTone(APP_PAYMENT_ROW_STATUS_LABELS[status])
}

export function PayStatusBadge({ status }: { status: AppPaymentRowStatus | null }) {
  const resolved = status ?? 'unpaid'
  return (
    <span className={`${viewCss.statusBadge} ${css.badge}`} data-tone={payStatusTone(resolved)}>
      {APP_PAYMENT_ROW_STATUS_LABELS[resolved]}
    </span>
  )
}

function amountPreview(node: PayNode): { main: string; sample: string | null } | { error: string } {
  const amountKind = node.amount.kind
  const amount = resolveAmountKopecks(
    amountKind === 'fixed'
      ? { kind: 'fixed', fixedRubles: node.amount.kind === 'fixed' ? node.amount.rubles : 0 }
      : { kind: 'field', fieldValue: SAMPLE_AMOUNT_RUBLES },
  )
  if (!amount.ok) return { error: amount.error }
  const charge = resolveCharge({
    amountKopecks: amount.amountKopecks,
    mode: node.mode,
    prepayPercent: node.prepayPercent,
    prepayFixedRubles: node.prepayFixedRubles,
  })
  if (!charge.ok) return { error: charge.error }
  const total = formatKopecks(amount.amountKopecks)
  const pay = formatKopecks(charge.chargeKopecks)
  const sample = amountKind === 'field' ? `на примере записи «${SAMPLE_TITLE}»` : null
  if (node.mode === 'prepay_percent') {
    const percent = node.prepayPercent ?? 30
    return { main: `Предоплата ${percent}% — ${pay} из ${total}`, sample }
  }
  if (node.mode === 'prepay_fixed') {
    return { main: `Предоплата ${pay} — ${pay} из ${total}`, sample }
  }
  return { main: `К оплате: ${pay}`, sample }
}

function TitleChip() {
  return (
    <span
      className={css.inlineChip}
      contentEditable={false}
      data-token="title"
      aria-label="Переменная: название записи"
    >
      Название записи
    </span>
  )
}

function PayDescriptionEditor({
  value,
  onChange,
}: {
  value: string
  onChange: (next: string) => void
}) {
  const editorRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const hintId = useId()
  const hasTitle = payDescriptionHasTitle(value)

  useEffect(() => {
    const root = editorRef.current
    if (!root) return
    if (serializePayDescription(root) === value) return
    root.replaceChildren()
    for (const part of parsePayDescription(value)) {
      if (part.type === 'text') root.append(document.createTextNode(part.text))
      else {
        const chip = document.createElement('span')
        chip.className = css.inlineChip ?? ''
        chip.contentEditable = 'false'
        chip.dataset.token = 'title'
        chip.setAttribute('aria-label', 'Переменная: название записи')
        chip.textContent = 'Название записи'
        root.append(chip)
      }
    }
  }, [value])

  const emit = () => {
    const root = editorRef.current
    if (!root) return
    onChange(serializePayDescription(root))
  }

  const insertField = () => {
    if (hasTitle) return
    const root = editorRef.current
    if (!root) {
      onChange(insertPayTitleToken(value))
      return
    }
    root.focus()
    const selection = window.getSelection()
    const chip = document.createElement('span')
    chip.className = css.inlineChip ?? ''
    chip.contentEditable = 'false'
    chip.dataset.token = 'title'
    chip.setAttribute('aria-label', 'Переменная: название записи')
    chip.textContent = 'Название записи'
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
    onChange(serializePayDescription(root))
  }

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
  }

  return (
    <div className={css.desc}>
      <span className={css.descLabel} id={labelId}>Описание платежа</span>
      <div className={css.descField}>
        <div
          ref={editorRef}
          className={css.descEditor}
          role="textbox"
          contentEditable
          suppressContentEditableWarning
          aria-labelledby={labelId}
          aria-describedby={hintId}
          aria-multiline="false"
          onInput={emit}
          onBlur={emit}
          onKeyDown={onKeyDown}
        >
          {parsePayDescription(value).map((part, index) => (
            part.type === 'title' ? <TitleChip key={`title-${index}`} /> : <span key={`text-${index}`}>{part.text}</span>
          ))}
        </div>
        <button
          type="button"
          className={css.descInsert}
          disabled={hasTitle}
          aria-label="Вставить поле"
          title="Вставить поле"
          onMouseDown={event => event.preventDefault()}
          onClick={insertField}
        >
          + Поле
        </button>
      </div>
      <p className={css.descHint} id={hintId}>Вставьте название записи — оно подставится в платёж.</p>
    </div>
  )
}

export function BuilderPaySettings({
  node,
  table,
  paymentsConnected,
  paymentsAvailable,
  appId,
  onChange,
}: {
  node: PayNode
  table?: BuilderV2Table
  paymentsConnected: boolean
  paymentsAvailable: boolean
  appId: string
  onChange: (node: PayNode) => void
}) {
  const numberFields = (table?.fields ?? []).filter(field =>
    ['number', 'formula', 'rollup', 'count'].includes(field.type),
  )
  const amountKind = node.amount.kind
  const fieldId = node.amount.kind === 'field' ? node.amount.fieldId : ''
  const fixedRubles = node.amount.kind === 'fixed' ? String(node.amount.rubles) : ''
  const preview = amountPreview(node)

  return (
    <div className={css.settings}>
      {!paymentsAvailable ? (
        <p className={css.hint} role="status">
          Приём оплаты недоступен на текущем тарифе или выключен.
        </p>
      ) : !paymentsConnected ? (
        <p className={css.hint} role="status">
          Магазин ещё не подключён.{' '}
          <Link href={`/apps/${encodeURIComponent(appId)}/payments`}>Настройки → Оплата</Link>
        </p>
      ) : null}

      <TextField
        label="Надпись на кнопке"
        maxLength={100}
        value={node.label}
        onChange={event => onChange({ ...node, name: event.target.value, label: event.target.value })}
      />

      <Select
        label="Сумма"
        value={amountKind}
        onValue={value => {
          if (value === 'fixed') {
            onChange({ ...node, amount: { kind: 'fixed', rubles: 1500 } })
            return
          }
          const first = numberFields[0]
          onChange({
            ...node,
            amount: first
              ? { kind: 'field', fieldId: first.id }
              : { kind: 'fixed', rubles: 1500 },
          })
        }}
        options={[
          { value: 'field', label: 'Из числового поля записи' },
          { value: 'fixed', label: 'Фиксированная сумма' },
        ]}
      />

      {amountKind === 'field' ? (
        <Select
          label="Поле суммы"
          value={fieldId}
          onValue={value => onChange({ ...node, amount: { kind: 'field', fieldId: value } })}
          options={numberFields.map(field => ({ value: field.id, label: field.name }))}
          placeholder={numberFields.length ? 'Выберите поле' : 'Нет числовых полей'}
          disabled={!numberFields.length}
        />
      ) : (
        <TextField
          label="Сумма, ₽"
          inputMode="decimal"
          value={fixedRubles}
          onChange={event => {
            const raw = event.target.value.replace(',', '.').replace(/[^\d.]/g, '')
            const rubles = Number(raw)
            if (!raw) return
            if (!Number.isFinite(rubles) || rubles <= 0) return
            onChange({ ...node, amount: { kind: 'fixed', rubles } })
          }}
        />
      )}

      <Select
        label="Тип оплаты"
        value={node.mode}
        onValue={value => onChange({ ...node, mode: value as AppPaymentMode })}
        options={MODE_OPTIONS}
      />

      {node.mode === 'prepay_percent' ? (
        <TextField
          label="Процент предоплаты"
          inputMode="numeric"
          value={String(node.prepayPercent ?? 30)}
          onChange={event => {
            const percent = Number(event.target.value.replace(/\D/g, ''))
            if (!Number.isFinite(percent)) return
            onChange({ ...node, prepayPercent: Math.min(99, Math.max(1, percent)) })
          }}
        />
      ) : null}

      {node.mode === 'prepay_fixed' ? (
        <TextField
          label="Сумма предоплаты, ₽"
          inputMode="decimal"
          value={String(node.prepayFixedRubles ?? 500)}
          onChange={event => {
            const raw = event.target.value.replace(',', '.').replace(/[^\d.]/g, '')
            const rubles = Number(raw)
            if (!raw || !Number.isFinite(rubles) || rubles <= 0) return
            onChange({ ...node, prepayFixedRubles: rubles })
          }}
        />
      ) : null}

      <PayDescriptionEditor
        value={node.descriptionTemplate}
        onChange={descriptionTemplate => onChange({ ...node, descriptionTemplate })}
      />

      <div className={css.preview}>
        <p className={css.previewLabel}>Предпросмотр суммы</p>
        {'error' in preview ? (
          <p className={css.previewValue}>{preview.error}</p>
        ) : (
          <>
            <p className={css.previewValue}>{preview.main}</p>
            {preview.sample ? <p className={css.previewSample}>{preview.sample}</p> : null}
          </>
        )}
      </div>
    </div>
  )
}

function payButtonLabel(input: {
  label: string
  status: AppPaymentRowStatus | null
  chargeKopecks: number
  amountKopecks: number
}): string {
  if (input.status === 'prepaid') {
    const remaining = Math.max(0, input.amountKopecks - input.chargeKopecks)
    return remaining > 0 ? `Доплатить ${formatKopecks(remaining)}` : input.label
  }
  return `${input.label} ${formatKopecks(input.chargeKopecks)}`
}

export function BuilderPayBlock({
  node,
  appId,
  tableId,
  recordId,
  recordTitle,
  amountValue,
  status,
  paymentsConnected,
  paymentsAvailable,
  editing,
  live,
  returnPath,
}: {
  node: PayNode
  appId: string
  tableId: string | null
  recordId?: string
  recordTitle: string
  amountValue: unknown
  status: AppPaymentRowStatus | null
  paymentsConnected: boolean
  paymentsAvailable: boolean
  editing?: boolean
  live?: boolean
  returnPath?: string
}) {
  const toast = useToast()
  const [pending, startTransition] = useTransition()
  const [busy, setBusy] = useState(false)

  const amount = resolveAmountKopecks(
    node.amount.kind === 'fixed'
      ? { kind: 'fixed', fixedRubles: node.amount.rubles }
      : { kind: 'field', fieldValue: amountValue },
  )
  const charge = amount.ok
    ? resolveCharge({
        amountKopecks: amount.amountKopecks,
        mode: node.mode,
        prepayPercent: node.prepayPercent,
        prepayFixedRubles: node.prepayFixedRubles,
      })
    : amount

  const remainingKopecks = amount.ok && charge.ok && status === 'prepaid'
    ? Math.max(0, amount.amountKopecks - charge.chargeKopecks)
    : null
  const showHint = !paymentsAvailable || !paymentsConnected
  const settled = status === 'paid' || status === 'refunded'
  const canPay = Boolean(
    live
    && !editing
    && paymentsAvailable
    && paymentsConnected
    && tableId
    && recordId
    && charge.ok
    && !settled
    && (status !== 'prepaid' || (remainingKopecks != null && remainingKopecks > 0)),
  )

  const onPay = () => {
    if (!canPay || !tableId || !recordId || !charge.ok || !amount.ok) return
    const topUp = status === 'prepaid' && remainingKopecks != null && remainingKopecks > 0
    setBusy(true)
    startTransition(() => {
      const returnUrl = returnPath
        ? `${window.location.origin}${returnPath}`
        : window.location.href
      void startRecordAppPaymentAction({
        appId,
        tableId,
        rowId: recordId,
        amountKopecks: topUp ? remainingKopecks : charge.amountKopecks,
        mode: topUp ? 'full' : node.mode,
        prepayPercent: topUp ? undefined : node.prepayPercent,
        prepayFixedKopecks: topUp || node.prepayFixedRubles == null
          ? undefined
          : Math.round(node.prepayFixedRubles * 100),
        description: renderPayDescription(node.descriptionTemplate, recordTitle),
        returnUrl,
      }).then(result => {
        setBusy(false)
        if (!result.ok) {
          toast.push(result.error, 'bad')
          return
        }
        const url = 'confirmationUrl' in result ? result.confirmationUrl : null
        if (!url) {
          toast.push('Не удалось открыть оплату', 'bad')
          return
        }
        window.location.assign(url)
      })
    })
  }

  const buttonText = charge.ok && amount.ok
    ? payButtonLabel({
        label: node.label,
        status,
        chargeKopecks: charge.chargeKopecks,
        amountKopecks: amount.amountKopecks,
      })
    : node.label

  return (
    <div className={css.block} data-editing={editing || undefined}>
      {!charge.ok ? (
        <p className={css.hint} role="status">{charge.error}</p>
      ) : null}

      {showHint ? (
        <p className={css.hint} role="status">
          {!paymentsAvailable
            ? 'Приём оплаты сейчас недоступен.'
            : (
                <>
                  Магазин ещё не подключён.{' '}
                  <Link href={`/apps/${encodeURIComponent(appId)}/payments`}>Настройки → Оплата</Link>
                </>
              )}
        </p>
      ) : null}

      {settled ? null : (
        <button
          type="button"
          className={styles.primary}
          disabled={!canPay || busy || pending}
          onClick={onPay}
        >
          {busy || pending ? 'Открываем оплату…' : buttonText}
        </button>
      )}
    </div>
  )
}

/** Dev/preview: статичная кнопка оплаты без серверных вызовов. */
export function BuilderPayPreview({
  label = 'Оплатить',
  status,
  chargeKopecks = 150_000,
  amountKopecks = 150_000,
  shopConnected = true,
  appId = 'app_dev_pay',
  editing = false,
}: {
  label?: string
  status: AppPaymentRowStatus | null
  chargeKopecks?: number
  amountKopecks?: number
  shopConnected?: boolean
  appId?: string
  editing?: boolean
}) {
  const settled = status === 'paid' || status === 'refunded'
  const text = payButtonLabel({ label, status, chargeKopecks, amountKopecks })
  return (
    <div className={css.block} data-editing={editing || undefined}>
      {!shopConnected ? (
        <p className={css.hint} role="status">
          Магазин ещё не подключён.{' '}
          <Link href={`/apps/${encodeURIComponent(appId)}/payments`}>Настройки → Оплата</Link>
        </p>
      ) : settled ? null : (
        <button type="button" className={styles.primary}>
          {text}
        </button>
      )}
    </div>
  )
}
