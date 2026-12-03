'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { purchaseMoney } from '@/lib/purchase-format'
import {
  flowerBouquetPricing,
  serializeFlowerBouquetLines,
  type FlowerBouquetLine,
  type FlowerBouquetStockItem,
} from '@/lib/flower-bouquet-shared'
import {
  FLOWER_OCCASIONS,
  parseFlowerOccasionIds,
  serializeFlowerOccasionIds,
  type FlowerOccasionId,
} from '@/lib/flower-extras-shared'
import { Switch } from '@/components/ui'
import { useBuilderV2FormContext } from './form-preview'
import { usePublishedV2 } from './published-context'
import { FlowerStockItemPicker } from './flower-stock-picker'
import { ShopQtyStepper } from './shop-storefront'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import ui from './view.module.css'

type Line = FlowerBouquetLine & { cost: number; stock: number }

/** Tech-card editor: name, photo, composition, markup / manual price, live pricing. */
export function FlowerBouquetEditor() {
  const context = useBuilderV2FormContext()
  const published = usePublishedV2()
  const flower = context?.app.flower
  const nameId = useId()
  const markupId = useId()
  const priceId = useId()
  const [name, setName] = useState('')
  const [lines, setLines] = useState<Line[]>([])
  const [markup, setMarkup] = useState(String(flower?.defaultMarkupPercent ?? 100))
  const [manualPrice, setManualPrice] = useState(false)
  const [priceText, setPriceText] = useState('')
  const [pickerOpen, setPickerOpen] = useState(false)
  const [replaceId, setReplaceId] = useState<string | null>(null)
  const [occasions, setOccasions] = useState<FlowerOccasionId[]>([])
  const hydrated = useRef(false)
  const addBtnRef = useRef<HTMLButtonElement>(null)
  const pickerAnchorRef = useRef<HTMLElement | null>(null)

  const compositionFieldId = flower?.bouquetCompositionFieldId
  const nameFieldId = flower?.bouquetNameFieldId
  const markupFieldId = flower?.bouquetMarkupFieldId
  const manualFieldId = flower?.bouquetManualPriceFieldId
  const priceFieldId = flower?.bouquetPriceFieldId
  const occasionsFieldId = flower?.bouquetOccasionsFieldId

  const sync = (next: {
    name?: string
    lines?: Line[]
    markup?: string
    manualPrice?: boolean
    priceText?: string
    occasions?: FlowerOccasionId[]
  }) => {
    if (!context || !flower || !compositionFieldId || !nameFieldId || !markupFieldId || !manualFieldId || !priceFieldId) return
    const nextName = next.name !== undefined ? next.name : name
    const nextLines = next.lines !== undefined ? next.lines : lines
    const nextMarkup = next.markup !== undefined ? next.markup : markup
    const nextManual = next.manualPrice !== undefined ? next.manualPrice : manualPrice
    const nextPriceText = next.priceText !== undefined ? next.priceText : priceText
    const nextOccasions = next.occasions !== undefined ? next.occasions : occasions
    if (next.name !== undefined) setName(next.name)
    if (next.lines !== undefined) setLines(next.lines)
    if (next.markup !== undefined) setMarkup(next.markup)
    if (next.manualPrice !== undefined) setManualPrice(next.manualPrice)
    if (next.priceText !== undefined) setPriceText(next.priceText)
    if (next.occasions !== undefined) setOccasions(next.occasions)

    const markupNum = Number(String(nextMarkup).replace(',', '.').replace(/[^\d.]/g, ''))
    const priceNum = Number(String(nextPriceText).replace(',', '.').replace(/[^\d.]/g, ''))
    const stockById = new Map<string, FlowerBouquetStockItem>(nextLines.map(line => [line.itemId, {
      id: line.itemId,
      name: line.name || 'Позиция',
      cost: line.cost,
      stock: line.stock,
    }]))
    const priced = flowerBouquetPricing({
      lines: nextLines,
      stockById,
      markupPercent: Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100),
      manualPrice: nextManual,
      priceOverride: nextManual && Number.isFinite(priceNum) ? priceNum : null,
    })

    context.change(nameFieldId, nextName)
    context.change(compositionFieldId, serializeFlowerBouquetLines(nextLines))
    context.change(markupFieldId, Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100))
    context.change(manualFieldId, nextManual)
    context.change(priceFieldId, nextManual
      ? (Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : priced.price)
      : priced.price)
    if (occasionsFieldId) context.change(occasionsFieldId, serializeFlowerOccasionIds(nextOccasions))
  }

  useEffect(() => {
    if (!context || !flower || hydrated.current) return
    hydrated.current = true
    const defaultMarkup = flower.defaultMarkupPercent ?? 100
    const existingOccasions = occasionsFieldId
      ? parseFlowerOccasionIds(context.values[occasionsFieldId])
      : []
    setMarkup(String(defaultMarkup))
    sync({
      name: '',
      lines: [],
      markup: String(defaultMarkup),
      manualPrice: false,
      priceText: '',
      occasions: existingOccasions,
    })
  }, [Boolean(context), Boolean(flower)])

  useEffect(() => {
    const body = document.querySelector('[role="dialog"][data-dialog] [class*="orderActionBody"], [role="dialog"] .orderActionBody')
      ?? document.querySelector('[role="dialog"] [class*="orderActionBody"]')
    if (body instanceof HTMLElement) body.scrollTop = 0
    const field = document.getElementById(nameId)
    field?.scrollIntoView({ block: 'nearest' })
  }, [nameId])

  if (!context || !flower || !compositionFieldId || !nameFieldId) return null

  const compositionInput = context.app.nodes.find(node =>
    node.type === 'input'
    && node.fieldId === compositionFieldId
    && context.app.nodes.some(form => form.id === context.scope.formId && form.type === 'form' && form.childIds.includes(node.id)),
  )
  const compositionError = compositionInput ? context.errors[compositionInput.id] : undefined
  const markupNum = Number(String(markup).replace(',', '.').replace(/[^\d.]/g, ''))
  const priceNum = Number(String(priceText).replace(',', '.').replace(/[^\d.]/g, ''))
  const stockById = new Map<string, FlowerBouquetStockItem>(lines.map(line => [line.itemId, {
    id: line.itemId,
    name: line.name || 'Позиция',
    cost: line.cost,
    stock: line.stock,
  }]))
  const priced = flowerBouquetPricing({
    lines,
    stockById,
    markupPercent: Number.isFinite(markupNum) ? markupNum : (flower.defaultMarkupPercent ?? 100),
    manualPrice,
    priceOverride: manualPrice && Number.isFinite(priceNum) ? priceNum : null,
  })
  const closePicker = () => {
    setPickerOpen(false)
    setReplaceId(null)
  }
  const openAdd = () => {
    setReplaceId(null)
    pickerAnchorRef.current = addBtnRef.current
    setPickerOpen(true)
  }
  const openReplace = (itemId: string, anchor: HTMLElement | null) => {
    setReplaceId(itemId)
    pickerAnchorRef.current = anchor || addBtnRef.current
    setPickerOpen(true)
  }
  const pick = (hit: { id: string; name: string; cost: number; stock: number }) => {
    if (replaceId) {
      if (hit.id !== replaceId && lines.some(line => line.itemId === hit.id)) return
      sync({
        lines: lines.map(line => line.itemId === replaceId
          ? { itemId: hit.id, name: hit.name, qty: Math.min(line.qty, Math.max(1, hit.stock)), cost: hit.cost, stock: hit.stock }
          : line),
      })
      closePicker()
      return
    }
    if (lines.some(line => line.itemId === hit.id)) return
    sync({
      lines: [...lines, { itemId: hit.id, name: hit.name, qty: 1, cost: hit.cost, stock: hit.stock }],
    })
    closePicker()
  }
  const setQty = (itemId: string, qty: number) => {
    const line = lines.find(entry => entry.itemId === itemId)
    const max = Math.max(1, line?.stock || 1)
    const next = Math.max(1, Math.min(max, Math.trunc(qty) || 1))
    sync({ lines: lines.map(entry => entry.itemId === itemId ? { ...entry, qty: next } : entry) })
  }

  const summary = <aside className={ui.flowerBouquetSummaryPane} aria-live="polite">
    <div className={ui.flowerBouquetSummary}>
      <div><span>Себестоимость</span><strong>{purchaseMoney(priced.cost)}</strong></div>
      <div><span>Наценка</span><strong>{priced.markupPercent} %</strong></div>
      <div><span>Цена</span><strong>{purchaseMoney(priced.price)}</strong></div>
      <div><span>Маржа</span><strong>{purchaseMoney(priced.margin)}</strong></div>
      <div><span>Доступно</span><strong>{priced.available}</strong></div>
    </div>
    {priced.clientCompositionText ? <p className={ui.flowerBouquetClientPreview}>
      <span>Для клиента</span>
      <strong>{priced.clientCompositionText}</strong>
    </p> : null}
  </aside>

  const addButton = <button
    ref={addBtnRef}
    type="button"
    className={`${styles.secondary} ${ui.flowerBouquetAdd}`}
    onClick={openAdd}
    disabled={!published}
    aria-expanded={pickerOpen && !replaceId}
    aria-haspopup="listbox"
  >
    <ProtoIcon name="plus" size={16} />
    Добавить цветок
  </button>

  return <div className={ui.flowerBouquetEditor} data-flower-field="bouquet">
    <div className={ui.flowerBouquetLayout}>
      <div className={ui.flowerBouquetMain}>
        <label className={ui.flowerWriteoffBlock} htmlFor={nameId}>
          <span className={ui.flowerWriteoffLabel}>Название</span>
          <input
            id={nameId}
            type="text"
            className={ui.flowerWriteoffNote}
            value={name}
            maxLength={200}
            placeholder="Например, Классика 7 роз"
            onChange={event => sync({ name: event.target.value })}
          />
        </label>

        <div className={ui.flowerBouquetPhoto} aria-label="Фото букета">
          <span className={ui.flowerBouquetPhotoSlot}>
            <ProtoIcon name="image" size={22} />
            <span>Фото букета</span>
          </span>
        </div>

        {occasionsFieldId ? (
          <div className={ui.flowerBouquetOccasions} data-flower-bouquet-occasions role="group" aria-label="Поводы">
            <span className={ui.flowerWriteoffLabel}>Поводы</span>
            <div className={ui.flowerBouquetOccasionChips}>
              {FLOWER_OCCASIONS.map(item => {
                const active = occasions.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={ui.flowerBouquetOccasionChip}
                    aria-pressed={active}
                    data-active={active || undefined}
                    onClick={() => {
                      const next = active
                        ? occasions.filter(id => id !== item.id)
                        : [...occasions, item.id]
                      sync({ occasions: next })
                    }}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        <div className={ui.purchaseEditorHead}>
          <h3>Состав</h3>
          {lines.length ? <span aria-label="Всего позиций">{lines.length} поз.</span> : null}
        </div>
        {compositionError ? <p role="alert" className={ui.dataError}>{compositionError}</p> : null}

        {!lines.length ? <div className={ui.purchaseEditorEmpty}>
          <p>Соберите букет из позиций склада</p>
          {addButton}
        </div> : null}

        {lines.length ? <ul className={ui.purchaseEditorLines}>
          {lines.map(line => <li key={line.itemId} className={`${ui.purchaseEditorLine} ${ui.flowerBouquetLine}`}>
            <div className={ui.purchaseEditorCopy}>
              <button
                type="button"
                className={ui.flowerItemPick}
                aria-label={`Выбрать позицию: ${line.name}`}
                onClick={event => openReplace(line.itemId, event.currentTarget)}
              >
                <strong>{line.name}</strong>
                <ProtoIcon name="down" size={16} />
              </button>
              <span className={ui.flowerWriteoffMeta}>{line.stock} шт · {purchaseMoney(line.cost)}/шт</span>
            </div>
            <div className={ui.flowerBouquetStepper}>
              <ShopQtyStepper
                name={line.name || 'позиция'}
                qty={line.qty}
                max={Math.max(1, line.stock || line.qty)}
                onChange={value => setQty(line.itemId, value)}
              />
            </div>
            <button
              type="button"
              className={ui.purchaseEditorRemove}
              aria-label={`Убрать ${line.name}`}
              onClick={() => sync({ lines: lines.filter(item => item.itemId !== line.itemId) })}
            >
              <ProtoIcon name="trash" size={18} />
            </button>
          </li>)}
        </ul> : null}

        {lines.length ? addButton : null}

        <div className={`${ui.flowerBouquetPricing} ${ui.flowerKassaPricingRow}`}>
          <label className={ui.flowerWriteoffBlock} htmlFor={markupId}>
            <span className={ui.flowerWriteoffLabel}>Наценка, %</span>
            <input
              id={markupId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={ui.flowerWriteoffQty}
              value={markup}
              disabled={manualPrice}
              onChange={event => sync({ markup: event.target.value.replace(/[^\d.,]/g, '') })}
            />
          </label>
          <div className={ui.flowerKassaPricingSwitch}>
            <Switch
              label="Ручная цена"
              checked={manualPrice}
              onChecked={next => {
                if (next) sync({ manualPrice: true, priceText: String(priced.price || '') })
                else sync({ manualPrice: false, priceText: '' })
              }}
            />
          </div>
          {manualPrice ? <label className={`${ui.flowerWriteoffBlock} ${ui.flowerKassaManualPrice}`} htmlFor={priceId}>
            <span className={ui.flowerWriteoffLabel}>Цена, ₽</span>
            <input
              id={priceId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              className={ui.flowerWriteoffQty}
              value={priceText}
              onChange={event => sync({ priceText: event.target.value.replace(/[^\d.,]/g, '') })}
            />
          </label> : null}
        </div>
      </div>
      {summary}
    </div>
    <FlowerStockItemPicker
      open={pickerOpen}
      anchorRef={pickerAnchorRef}
      title={replaceId ? 'Заменить позицию' : 'Добавить цветок'}
      composed={replaceId
        ? lines.filter(line => line.itemId !== replaceId).map(line => ({
          itemId: line.itemId,
          qty: line.qty,
          stock: line.stock,
        }))
        : lines.map(line => ({
          itemId: line.itemId,
          qty: line.qty,
          stock: line.stock,
        }))}
      onClose={closePicker}
      onPick={item => pick(item)}
      onQtyChange={(itemId, qty) => setQty(itemId, qty)}
    />
  </div>
}
