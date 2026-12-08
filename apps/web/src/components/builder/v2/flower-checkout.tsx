'use client'

import { useEffect, useId, useState } from 'react'
import type { AppV2, AppV2Record } from '@tableapp/schema/app-v2'
import {
  FLOWER_CARD_TEXT_MAX,
  FLOWER_STOREFRONT_TODAY,
  flowerCartLineKey,
  flowerCartPositionsWord,
  flowerCartTotal,
  flowerDeliverySlotByLabel,
  flowerOrderSlotsForDay,
  normalizeFlowerDelivery,
  type FlowerCartLine,
  parseFlowerCart,
  serializeFlowerCart,
} from '@/lib/flower-order-shared'
import {
  flowerBasketPayload,
  readFlowerBasket,
  subscribeFlowerBasket,
  writeFlowerBasket,
  type FlowerBasket,
} from '@/lib/flower-basket'
import { loadFlowerAccountAction } from '@/app/flower-account-actions'
import { builderCalendarDate } from '@/lib/builder-v2-calendar'
import { flowerSlotShortReason } from '@/lib/flower-delivery'
import { flowerMoney } from '@/lib/flower-money'
import { DateField, Switch } from '@/components/ui'
import { formatRuDate } from '@/components/ui/format'
import styles from '../prototype/prototype.module.css'
import { useBuilderV2FormContext } from './form-preview'
import { FlowerBouquetArt } from './flower-bouquet-art'
import { FlowerClientHeader } from './flower-client-chrome'
import { flowerGlyphForComposition } from '@/lib/flower-glyph'
import { usePublishedV2 } from './published-context'
import ui from './view.module.css'

const DEMO_NOW = new Date(`${FLOWER_STOREFRONT_TODAY}T12:00:00`)

/** Form date fields store Moscow midnight as UTC ISO — normalize to YYYY-MM-DD for pickers/slots. */
function flowerCheckoutDay(raw: unknown): string {
  const normalized = builderCalendarDate(raw, 'date')
  if (normalized) return normalized
  const text = String(raw ?? '').trim()
  const ymd = /^(\d{4}-\d{2}-\d{2})/.exec(text)
  return ymd?.[1] || FLOWER_STOREFRONT_TODAY
}

function useFlowerBasket(appId: string) {
  const [basket, setBasket] = useState<FlowerBasket>({ requestId: '', items: [] })
  useEffect(() => {
    setBasket(readFlowerBasket(appId))
    return subscribeFlowerBasket(appId, () => setBasket(readFlowerBasket(appId)))
  }, [appId])
  const update = (next: FlowerBasket) => {
    writeFlowerBasket(appId, next)
    setBasket(next)
  }
  return { basket, update }
}

function errorForField(context: NonNullable<ReturnType<typeof useBuilderV2FormContext>>, fieldId: string | undefined) {
  if (!fieldId || !context.state) return undefined
  const field = context.state.fields.find(entry => entry.fieldId === fieldId)
  if (!field) return undefined
  return context.errors[field.nodeId]
}

function ChipGroup({
  label,
  value,
  options,
  onChange,
  disabled,
  error,
  grid,
}: {
  label: string
  value: string
  options: { id: string; label: string; price?: string; disabled?: boolean; title?: string }[]
  onChange: (id: string) => void
  disabled?: boolean
  error?: string
  grid?: boolean
}) {
  const errorId = useId()
  return (
    <div className={ui.flowerCheckoutField} data-invalid={Boolean(error) || undefined}>
      <span className={ui.flowerCheckoutLabel}>{label}</span>
      <div className={ui.flowerCheckoutChips} data-grid={grid || undefined} role="radiogroup" aria-label={label} aria-describedby={error ? errorId : undefined}>
        {options.map(option => {
          const unavailable = Boolean(option.disabled)
          const reason = unavailable ? (option.title || 'Уже недоступен') : undefined
          return (
            <span key={option.id} className={ui.flowerCheckoutChipCell} data-unavailable={unavailable || undefined}>
              <button
                type="button"
                role="radio"
                aria-checked={value === option.id}
                aria-disabled={unavailable || undefined}
                disabled={disabled || unavailable}
                title={reason || option.title}
                className={ui.flowerCheckoutChip}
                data-active={!unavailable && value === option.id || undefined}
                data-unavailable={unavailable || undefined}
                data-priced={!unavailable && option.price ? true : undefined}
                onClick={() => { if (!unavailable) onChange(option.id) }}
              >
                <span className={ui.flowerCheckoutChipLabel}>{option.label}</span>
                {unavailable
                  ? <span className={ui.flowerCheckoutChipReason}>{reason}</span>
                  : option.price ? <span className={ui.flowerCheckoutChipPrice}>{option.price}</span> : null}
              </button>
            </span>
          )
        })}
      </div>
      {error ? <span className={ui.dataError} id={errorId} role="alert">{error}</span> : null}
    </div>
  )
}

function TextField({
  label,
  value,
  onChange,
  disabled,
  error,
  required,
  type = 'text',
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  error?: string
  required?: boolean
  type?: 'text' | 'tel'
  placeholder?: string
}) {
  const id = useId()
  const errorId = error ? `${id}-error` : undefined
  return (
    <div className={`${ui.input} ${ui.flowerCheckoutField}`} data-invalid={Boolean(error) || undefined}>
      <label htmlFor={id}>{label}{required ? ' *' : ''}</label>
      <input
        id={id}
        type={type}
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={errorId}
        aria-required={required}
        onChange={event => onChange(event.target.value)}
      />
      {error ? <span className={ui.dataError} id={errorId} role="alert">{error}</span> : null}
    </div>
  )
}

/** Sync flower basket → checkout form cart/submission fields. */
export function FlowerCheckoutSync() {
  const context = useBuilderV2FormContext()
  const flower = context?.app.flower
  const appId = context?.app.id
  const formId = context?.scope.formId
  const ready = Boolean(context?.state && !context?.disabled)
  const change = context?.change
  const cart = flower?.orderCartFieldId ? context?.values[flower.orderCartFieldId] : undefined
  const token = flower?.orderSubmissionFieldId ? context?.values[flower.orderSubmissionFieldId] : undefined
  useEffect(() => {
    if (!change || !appId || !flower?.checkoutFormId || !flower.orderCartFieldId || !flower.orderSubmissionFieldId) return
    if (formId !== flower.checkoutFormId || !ready) return
    const basket = readFlowerBasket(appId)
    const base = parseFlowerCart(flowerBasketPayload(basket))
    const occasion = parseFlowerCart(cart).occasion
    const payload = serializeFlowerCart({ ...base, ...(occasion ? { occasion } : {}) })
    if (cart !== payload) change(flower.orderCartFieldId, payload)
    if (token !== basket.requestId) change(flower.orderSubmissionFieldId, basket.requestId)
  }, [appId, change, flower, formId, ready, cart, token])
  return null
}

/** Custom flower checkout UI bound to form context. */
export function FlowerCheckoutEditor() {
  const context = useBuilderV2FormContext()
  const flower = context?.app.flower
  const { basket } = useFlowerBasket(context?.app.id ?? '')
  const [hydrated, setHydrated] = useState(false)
  const [rememberOccasion, setRememberOccasion] = useState(false)
  const [occasionTitle, setOccasionTitle] = useState('')
  const [occasionDate, setOccasionDate] = useState(FLOWER_STOREFRONT_TODAY)

  const published = usePublishedV2()
  const [accountPrefillDone, setAccountPrefillDone] = useState(false)

  useEffect(() => {
    if (!context || !flower || hydrated) return
    if (!context.state || context.disabled) return
    setHydrated(true)
    const defaults: Array<[string | undefined, unknown]> = [
      [flower.orderDateFieldId, FLOWER_STOREFRONT_TODAY],
      [flower.orderFulfillmentFieldId, flower.orderFulfillmentDelivery],
      [flower.orderPaymentFieldId, flower.orderPaymentOnReceive],
      [flower.orderRecipientOtherFieldId, false],
    ]
    for (const [fieldId, value] of defaults) {
      if (!fieldId) continue
      const current = context.values[fieldId]
      if (current == null || current === '') context.change(fieldId, value as never)
    }
    const day = flowerCheckoutDay(context.values[flower.orderDateFieldId!])
    if (flower.orderDateFieldId && day !== context.values[flower.orderDateFieldId!]) {
      context.change(flower.orderDateFieldId, day)
    }
    const delivery = normalizeFlowerDelivery(flower.delivery)
    const slots = flowerOrderSlotsForDay(day || FLOWER_STOREFRONT_TODAY, DEMO_NOW, delivery)
    const currentSlot = String(context.values[flower.orderSlotFieldId!] ?? '')
    const firstOpen = slots.find(entry => !entry.disabled)?.slot
    if (flower.orderSlotFieldId && firstOpen && (!currentSlot || slots.find(entry => entry.slot === currentSlot)?.disabled)) {
      context.change(flower.orderSlotFieldId, firstOpen)
    }
  }, [context, flower, hydrated])

  useEffect(() => {
    if (!context || !flower || accountPrefillDone || !context.state || context.disabled) return
    if (!published?.actor?.authenticated || !published.slug) {
      setAccountPrefillDone(true)
      return
    }
    let cancelled = false
    void loadFlowerAccountAction(published.slug).then(result => {
      if (cancelled) return
      setAccountPrefillDone(true)
      if (!result.ok) return
      const profile = result.data
      const fill = (fieldId: string | undefined, value: string, force = false) => {
        if (!fieldId || !value.trim()) return
        const current = context.values[fieldId]
        if (!force && current != null && current !== '') return
        context.change(fieldId, value as never)
      }
      fill(flower.orderClientNameFieldId, profile.name)
      fill(flower.orderClientPhoneFieldId, profile.phone)

      type OrderPreset = {
        date?: string
        recipientName?: string
        recipientPhone?: string
        address?: string
      }
      let preset: OrderPreset | null = null
      try {
        const raw = sessionStorage.getItem('flower-account-order-preset')
        if (raw) {
          preset = JSON.parse(raw) as OrderPreset
          sessionStorage.removeItem('flower-account-order-preset')
        }
      } catch { /* ignore */ }

      if (preset?.date && flower.orderDateFieldId) {
        fill(flower.orderDateFieldId, preset.date, true)
      }
      const recipientName = preset?.recipientName || profile.recipients[0]?.name || ''
      const recipientPhone = preset?.recipientPhone || profile.recipients[0]?.phone || ''
      const address = preset?.address || profile.recipients[0]?.address || ''
      if (recipientName.trim() || address.trim()) {
        const other = context.values[flower.orderRecipientOtherFieldId!]
        if (other == null || other === '' || other === false) {
          context.change(flower.orderRecipientOtherFieldId!, true as never)
        }
        fill(flower.orderRecipientNameFieldId, recipientName, Boolean(preset?.recipientName))
        fill(flower.orderRecipientPhoneFieldId, recipientPhone, Boolean(preset?.recipientPhone))
        fill(flower.orderAddressFieldId, address, Boolean(preset?.address))
      }
    })
    return () => { cancelled = true }
  }, [accountPrefillDone, context, flower, published])

  useEffect(() => {
    if (!context || !flower?.orderCartFieldId || !context.state || context.disabled) return
    const base = parseFlowerCart(flowerBasketPayload(basket))
    const next = serializeFlowerCart({
      ...base,
      ...(rememberOccasion && occasionTitle.trim()
        ? { occasion: { title: occasionTitle.trim(), date: occasionDate || FLOWER_STOREFRONT_TODAY } }
        : {}),
    })
    if (String(context.values[flower.orderCartFieldId] ?? '') !== next) {
      context.change(flower.orderCartFieldId, next)
    }
  }, [basket, context, flower, rememberOccasion, occasionTitle, occasionDate])

  if (!context || !flower) return null

  const set = (fieldId: string | undefined, value: unknown) => {
    if (!fieldId || context.disabled) return
    context.change(fieldId, value as never)
  }

  const deliveryConfig = normalizeFlowerDelivery(flower.delivery)
  const fulfillment = String(context.values[flower.orderFulfillmentFieldId!] ?? flower.orderFulfillmentDelivery ?? '')
  const day = flowerCheckoutDay(context.values[flower.orderDateFieldId!])
  const slot = String(context.values[flower.orderSlotFieldId!] ?? '')
  const clientName = String(context.values[flower.orderClientNameFieldId!] ?? '')
  const clientPhone = String(context.values[flower.orderClientPhoneFieldId!] ?? '')
  const recipientOther = context.values[flower.orderRecipientOtherFieldId!] === true
    || context.values[flower.orderRecipientOtherFieldId!] === 'true'
  const recipientName = String(context.values[flower.orderRecipientNameFieldId!] ?? '')
  const recipientPhone = String(context.values[flower.orderRecipientPhoneFieldId!] ?? '')
  const address = String(context.values[flower.orderAddressFieldId!] ?? '')
  const cardText = String(context.values[flower.orderCardTextFieldId!] ?? '')
  const payment = String(context.values[flower.orderPaymentFieldId!] ?? flower.orderPaymentOnReceive ?? '')

  const slotOptions = flowerOrderSlotsForDay(day, DEMO_NOW, deliveryConfig).map(entry => ({
    id: entry.slot,
    label: entry.slot,
    price: entry.price > 0 ? flowerMoney(entry.price) : 'Бесплатно',
    disabled: entry.disabled,
    title: entry.disabled ? flowerSlotShortReason(entry.reason) : (entry.price > 0 ? `Доставка ${flowerMoney(entry.price)}` : 'Доставка бесплатно'),
  }))

  const lines = basket.items
  const goodsTotal = flowerCartTotal(lines)
  const selectedSlot = flowerDeliverySlotByLabel(deliveryConfig, slot)
  const isDelivery = fulfillment === flower.orderFulfillmentDelivery
  const deliveryFee = isDelivery ? (selectedSlot?.price ?? 0) : 0
  const total = goodsTotal + deliveryFee
  const positions = lines.reduce((sum, item) => sum + item.qty, 0)
  const addressRequired = isDelivery || recipientOther

  const submitLabel = context.disabled
    ? 'Сохраняем…'
    : `Оформить заказ · ${flowerMoney(total)}`
  const goStorefront = () => {
    if (!flower.storefrontScreenId) return
    if (published) published.navigate(flower.storefrontScreenId)
  }

  const summary = (
    <aside className={ui.flowerCheckoutSummary} aria-label="Состав заказа">
      <h3>Ваш заказ</h3>
      {lines.length === 0 ? (
        <p className={ui.hint}>Корзина пуста — вернитесь на витрину.</p>
      ) : (
        <ul className={ui.flowerCheckoutSummaryList}>
          {lines.map(item => (
            <li key={flowerCartLineKey(item)} className={ui.flowerCheckoutSummaryLine}>
              <LineThumb name={item.name} composition={item.compositionText} />
              <div className={ui.flowerCheckoutSummaryCopy}>
                <strong title={item.name}>{item.name}</strong>
                {item.compositionText ? <small>{item.compositionText}</small> : null}
                <span className={ui.flowerCheckoutSummaryQty}>×{item.qty}</span>
              </div>
              <span className={ui.flowerCheckoutSummaryPrice}>{flowerMoney(item.price * item.qty)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className={ui.flowerCheckoutSummaryTotals}>
        <p><span>Товары</span><strong>{flowerMoney(goodsTotal)}</strong></p>
        <p>
          <span>Доставка</span>
          <strong>{!isDelivery ? '—' : deliveryFee > 0 ? flowerMoney(deliveryFee) : 'бесплатно'}</strong>
        </p>
        <p data-total>
          <span>Итого</span>
          <strong>{flowerMoney(total)}</strong>
        </p>
      </div>
      <button type="submit" className={`${styles.primary} ${ui.flowerCheckoutSubmitDesktop}`} disabled={context.disabled || positions < 1}>
        {submitLabel}
      </button>
    </aside>
  )

  return (
    <div className={ui.flowerCheckout} data-flower-checkout-editor>
      <FlowerClientHeader
        app={context.app}
        onCart={undefined}
        onHome={goStorefront}
      />
      <div className={ui.flowerCheckoutLayout}>
        <div className={ui.flowerCheckoutForm}>
          <h2 className={ui.flowerCheckoutTitle}>Оформление заказа</h2>
          {positions > 0 ? (
            <p className={ui.flowerCheckoutMeta}>
              {positions} {flowerCartPositionsWord(positions)} · {flowerMoney(total)}
            </p>
          ) : null}

          <ChipGroup
            label="Получение"
            value={fulfillment}
            disabled={context.disabled}
            error={errorForField(context, flower.orderFulfillmentFieldId)}
            options={[
              { id: flower.orderFulfillmentDelivery!, label: 'Доставка' },
              { id: flower.orderFulfillmentPickup!, label: 'Самовывоз' },
            ]}
            onChange={id => set(flower.orderFulfillmentFieldId, id)}
          />

          <div className={ui.flowerCheckoutField} data-invalid={Boolean(errorForField(context, flower.orderDateFieldId)) || undefined}>
            <DateField
              label="Дата"
              disabled={context.disabled}
              min={FLOWER_STOREFRONT_TODAY}
              value={day}
              onValue={next => {
                const nextDay = next || FLOWER_STOREFRONT_TODAY
                set(flower.orderDateFieldId, nextDay)
                const nextSlots = flowerOrderSlotsForDay(nextDay, DEMO_NOW, deliveryConfig)
                const stillOk = nextSlots.find(entry => entry.slot === slot && !entry.disabled)
                if (!stillOk) {
                  const open = nextSlots.find(entry => !entry.disabled)?.slot
                  if (open) set(flower.orderSlotFieldId, open)
                }
              }}
            />
            {errorForField(context, flower.orderDateFieldId) ? (
              <span className={ui.dataError} role="alert">{errorForField(context, flower.orderDateFieldId)}</span>
            ) : null}
          </div>

          <ChipGroup
            label="Интервал"
            value={slot}
            disabled={context.disabled}
            error={errorForField(context, flower.orderSlotFieldId)}
            options={slotOptions}
            grid
            onChange={id => set(flower.orderSlotFieldId, id)}
          />

          <TextField
            label="Имя"
            required
            disabled={context.disabled}
            value={clientName}
            onChange={value => set(flower.orderClientNameFieldId, value)}
            error={errorForField(context, flower.orderClientNameFieldId)}
          />
          <TextField
            label="Телефон"
            type="tel"
            required
            disabled={context.disabled}
            value={clientPhone}
            onChange={value => set(flower.orderClientPhoneFieldId, value)}
            error={errorForField(context, flower.orderClientPhoneFieldId)}
          />

          <div className={ui.flowerCheckoutSwitch}>
            <Switch
              label="Получатель — другой человек"
              checked={recipientOther}
              disabled={context.disabled}
              onChecked={checked => set(flower.orderRecipientOtherFieldId, checked)}
            />
          </div>

          {recipientOther ? (
            <>
              <TextField
                label="Имя получателя"
                required
                disabled={context.disabled}
                value={recipientName}
                onChange={value => set(flower.orderRecipientNameFieldId, value)}
                error={errorForField(context, flower.orderRecipientNameFieldId)}
              />
              <TextField
                label="Телефон получателя"
                type="tel"
                required
                disabled={context.disabled}
                value={recipientPhone}
                onChange={value => set(flower.orderRecipientPhoneFieldId, value)}
                error={errorForField(context, flower.orderRecipientPhoneFieldId)}
              />
            </>
          ) : null}

          {addressRequired ? (
            <TextField
              label="Адрес"
              required
              disabled={context.disabled}
              value={address}
              onChange={value => set(flower.orderAddressFieldId, value)}
              error={errorForField(context, flower.orderAddressFieldId)}
            />
          ) : null}

          <div className={ui.flowerCheckoutField}>
            <label className={ui.flowerCheckoutLabel} htmlFor="flower-card-text">Текст открытки</label>
            <textarea
              id="flower-card-text"
              rows={3}
              disabled={context.disabled}
              value={cardText}
              maxLength={FLOWER_CARD_TEXT_MAX}
              onChange={event => set(flower.orderCardTextFieldId, event.target.value.slice(0, FLOWER_CARD_TEXT_MAX))}
            />
            <span className={ui.flowerCheckoutCounter}>{cardText.length}/{FLOWER_CARD_TEXT_MAX}</span>
            {errorForField(context, flower.orderCardTextFieldId) ? (
              <span className={ui.dataError} role="alert">{errorForField(context, flower.orderCardTextFieldId)}</span>
            ) : null}
          </div>

          <ChipGroup
            label="Оплата"
            value={payment}
            disabled={context.disabled}
            error={errorForField(context, flower.orderPaymentFieldId)}
            options={[
              { id: flower.orderPaymentOnReceive!, label: 'При получении' },
              { id: flower.orderPaymentTransfer!, label: 'Переводом' },
            ]}
            onChange={id => set(flower.orderPaymentFieldId, id)}
          />

          <div className={ui.flowerCheckoutSwitch} data-flower-checkout-occasion>
            <Switch
              label="Запомнить повод"
              checked={rememberOccasion}
              disabled={context.disabled}
              onChecked={setRememberOccasion}
            />
          </div>
          {rememberOccasion ? (
            <>
              <TextField
                label="Повод"
                required
                disabled={context.disabled}
                value={occasionTitle}
                onChange={setOccasionTitle}
              />
              <div className={ui.flowerCheckoutField} data-flower-checkout-occasion-date>
                <DateField
                  label="Дата повода"
                  value={occasionDate}
                  onValue={setOccasionDate}
                  disabled={context.disabled}
                  mask="day-month"
                />
              </div>
            </>
          ) : null}
        </div>
        {summary}
      </div>

      <div className={ui.flowerCheckoutStickyBar} data-flower-checkout-bar>
        <button type="submit" className={styles.primary} disabled={context.disabled || positions < 1}>
          {submitLabel}
        </button>
      </div>
    </div>
  )
}

function LineThumb({ name, composition }: { name: string; composition: string }) {
  // Prefer the primary flower from the title so checkout thumbs match storefront cards.
  const glyph = flowerGlyphForComposition(name, '')
  return <FlowerBouquetArt glyph={glyph} size="line" />
}

function fulfillmentLabel(flower: NonNullable<AppV2['flower']>, raw: string) {
  if (raw === flower.orderFulfillmentPickup) return 'Самовывоз'
  if (raw === flower.orderFulfillmentDelivery) return 'Доставка'
  return raw || '—'
}

function paymentLabel(flower: NonNullable<AppV2['flower']>, raw: string) {
  if (raw === flower.orderPaymentTransfer) return 'Переводом'
  if (raw === flower.orderPaymentOnReceive) return 'При получении'
  return raw || '—'
}

/** Public success summary after place_flower_order. */
export function FlowerOrderSuccess({
  app,
  record,
  onBack,
}: {
  app: AppV2
  record: AppV2Record
  onBack?: () => void
}) {
  const flower = app.flower
  if (!flower) return null
  const number = flower.orderNumberFieldId ? String(record.values[flower.orderNumberFieldId] ?? '') : ''
  const day = flower.orderDateFieldId ? String(record.values[flower.orderDateFieldId] ?? '') : ''
  const slot = flower.orderSlotFieldId ? String(record.values[flower.orderSlotFieldId] ?? '') : ''
  const totalRaw = flower.orderTotalFieldId ? Number(record.values[flower.orderTotalFieldId]) : NaN
  const composition = flower.orderCompositionFieldId ? String(record.values[flower.orderCompositionFieldId] ?? '') : ''
  const fulfillment = flower.orderFulfillmentFieldId ? String(record.values[flower.orderFulfillmentFieldId] ?? '') : ''
  const payment = flower.orderPaymentFieldId ? String(record.values[flower.orderPaymentFieldId] ?? '') : ''
  const clientName = flower.orderClientNameFieldId ? String(record.values[flower.orderClientNameFieldId] ?? '') : ''
  const status = flower.orderStatusFieldId ? String(record.values[flower.orderStatusFieldId] ?? '') : ''
  const cart = flower.orderCartFieldId ? parseFlowerCart(record.values[flower.orderCartFieldId]) : { requestId: '', items: [] as FlowerCartLine[] }
  const lines = cart.items
  const compositionLines = lines.length
    ? lines.map(item => `${item.qty}× ${item.name}${item.compositionText ? ` — ${item.compositionText}` : ''}`)
    : composition
      ? composition.split(/\s*[;|]\s*|\n+/).map(part => part.trim()).filter(Boolean)
      : []

  return (
    <div className={ui.flowerOrderSuccess} data-flower-order-success>
      <FlowerClientHeader app={app} onHome={onBack} />
      <div className={ui.flowerOrderSuccessCard}>
        <h1 className={ui.flowerOrderSuccessHeading}>Заказ принят</h1>
        <p className={ui.flowerOrderSuccessNumber}>{number || 'Заказ'}</p>
        <p className={ui.flowerOrderSuccessLead}>
          {formatRuDate(flowerCheckoutDay(day)) || '—'}
          {slot ? ` · ${slot}` : ''}
          {fulfillment ? ` · ${fulfillmentLabel(flower, fulfillment)}` : ''}
        </p>
        {Number.isFinite(totalRaw) ? (
          <p className={ui.flowerOrderSuccessTotal}>{flowerMoney(totalRaw)}</p>
        ) : null}
        {clientName ? <p className={ui.flowerOrderSuccessClient}>{clientName}</p> : null}
        {payment ? <p className={ui.flowerOrderSuccessPayment}>{paymentLabel(flower, payment)}</p> : null}
        {status ? <span className={ui.statusBadge} data-tone="blue">{status === flower.orderStatusNew ? 'Новый' : status}</span> : null}
        {compositionLines.length ? (
          <ul className={ui.flowerOrderSuccessLines}>
            {compositionLines.map((line, index) => (
              <li key={`${line}-${index}`}>{line}</li>
            ))}
          </ul>
        ) : null}
        {onBack ? (
          <button type="button" className={styles.primary} onClick={onBack}>
            На витрину
          </button>
        ) : null}
      </div>
    </div>
  )
}

/** Exported for tests / tooling — demo calendar day. */
export function flowerCheckoutDemoDay() {
  return FLOWER_STOREFRONT_TODAY
}

export function flowerCheckoutSlotOptions(day = FLOWER_STOREFRONT_TODAY, delivery?: Parameters<typeof flowerOrderSlotsForDay>[2]) {
  return flowerOrderSlotsForDay(day, DEMO_NOW, delivery)
}
