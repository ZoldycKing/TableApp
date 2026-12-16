'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import {
  APP_PAYMENT_ROW_STATUS_LABELS,
  type AppPaymentMode,
  type AppPaymentRowStatus,
} from '@tableapp/schema'
import type { AppV2Node } from '@tableapp/schema/app-v2'
import { startRecordAppPaymentAction } from '@/app/app-payment-actions'
import { Button, Select, TextField, useToast } from '@/components/ui'
import type { BuilderV2Table } from '@/lib/builder-v2'
import {
  formatKopecks,
  renderPayDescription,
  resolveAmountKopecks,
  resolveCharge,
} from '@/lib/app-payments/amount'
import { builderV2StatusTone } from './record-presentation'
import css from './pay-block.module.css'
import styles from '../prototype/prototype.module.css'

type PayNode = Extract<AppV2Node, { type: 'pay' }>

const MODE_OPTIONS: { value: AppPaymentMode; label: string }[] = [
  { value: 'full', label: 'Полная оплата' },
  { value: 'prepay_percent', label: 'Предоплата, %' },
  { value: 'prepay_fixed', label: 'Предоплата, ₽' },
]

export function payStatusTone(status: AppPaymentRowStatus | null): string {
  if (!status) return 'neutral'
  return builderV2StatusTone(APP_PAYMENT_ROW_STATUS_LABELS[status])
}

export function PayStatusBadge({ status }: { status: AppPaymentRowStatus | null }) {
  if (!status) return null
  return (
    <span className={css.badge} data-tone={payStatusTone(status)}>
      {APP_PAYMENT_ROW_STATUS_LABELS[status]}
    </span>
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

  const preview = (() => {
    const amount = resolveAmountKopecks(
      amountKind === 'fixed'
        ? { kind: 'fixed', fixedRubles: node.amount.kind === 'fixed' ? node.amount.rubles : 0 }
        : { kind: 'field', fieldValue: 1500 },
    )
    if (!amount.ok) return amount.error
    const charge = resolveCharge({
      amountKopecks: amount.amountKopecks,
      mode: node.mode,
      prepayPercent: node.prepayPercent,
      prepayFixedRubles: node.prepayFixedRubles,
    })
    if (!charge.ok) return charge.error
    const label = node.mode === 'full' ? 'К оплате' : 'Предоплата'
    const sample = amountKind === 'field' ? ' (пример 1 500 ₽)' : ''
    return `${label}: ${formatKopecks(charge.chargeKopecks)}${sample}`
  })()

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

      <TextField
        label="Описание платежа"
        hint="В шаблоне можно использовать {{title}} — название записи."
        maxLength={250}
        value={node.descriptionTemplate}
        onChange={event => onChange({ ...node, descriptionTemplate: event.target.value })}
      />

      <div className={css.preview}>
        <p className={css.previewLabel}>Предпросмотр суммы</p>
        <p className={css.previewValue}>{preview}</p>
      </div>
    </div>
  )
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

  const showHint = !paymentsAvailable || !paymentsConnected
  const canPay = Boolean(
    live
    && !editing
    && paymentsAvailable
    && paymentsConnected
    && tableId
    && recordId
    && charge.ok
    && status !== 'paid'
    && status !== 'refunded',
  )

  const onPay = () => {
    if (!canPay || !tableId || !recordId || !charge.ok) return
    setBusy(true)
    startTransition(() => {
      const returnUrl = returnPath
        ? `${window.location.origin}${returnPath}`
        : window.location.href
      void startRecordAppPaymentAction({
        appId,
        tableId,
        rowId: recordId,
        amountKopecks: charge.amountKopecks,
        mode: node.mode,
        prepayPercent: node.prepayPercent,
        prepayFixedKopecks: node.prepayFixedRubles != null
          ? Math.round(node.prepayFixedRubles * 100)
          : undefined,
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

  return (
    <div className={css.block}>
      <div className={css.row}>
        <PayStatusBadge status={status} />
        {status === 'paid' || status === 'refunded' ? null : charge.ok ? (
          <p className={css.amount}>
            {node.mode === 'full' ? 'К оплате' : 'Предоплата'}
            {' · '}
            {formatKopecks(charge.chargeKopecks)}
          </p>
        ) : (
          <p className={css.hint} role="status">{charge.error}</p>
        )}
      </div>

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

      {status === 'paid' || status === 'refunded' ? null : (
        <button
          type="button"
          className={styles.primary}
          disabled={!canPay || busy || pending}
          onClick={onPay}
        >
          {busy || pending ? 'Открываем оплату…' : node.label}
        </button>
      )}
    </div>
  )
}

/** Dev/preview: статичная карточка без серверных вызовов. */
export function BuilderPayPreview({
  label = 'Оплатить',
  status,
  amountLabel,
  shopConnected = true,
  appId = 'app_dev_pay',
}: {
  label?: string
  status: AppPaymentRowStatus | null
  amountLabel: string
  shopConnected?: boolean
  appId?: string
}) {
  const settled = status === 'paid' || status === 'refunded'
  return (
    <div className={css.block}>
      <div className={css.row}>
        <PayStatusBadge status={status} />
        {!settled && amountLabel ? <p className={css.amount}>{amountLabel}</p> : null}
      </div>
      {!shopConnected ? (
        <p className={css.hint} role="status">
          Магазин ещё не подключён.{' '}
          <Link href={`/apps/${encodeURIComponent(appId)}/payments`}>Настройки → Оплата</Link>
        </p>
      ) : settled ? null : (
        <Button type="button" variant="primary">
          {label}
        </Button>
      )}
    </div>
  )
}
