import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { rows } from '@tableapp/db'
import {
  flowerBouquetClientCompositionText,
  parseFlowerBouquetLines,
} from './flower-bouquet-shared'
import { builderCalendarDate } from './builder-v2-calendar'
import {
  FLOWER_CARD_TEXT_MAX,
  flowerCartTotal,
  flowerDeliverySlotByLabel,
  flowerOrderNumber,
  flowerOrderSlotsForDay,
  normalizeFlowerDelivery,
  parseFlowerCart,
  type FlowerCartLine,
} from './flower-order-shared'
import { flowerOccasionFromCheckout } from './flower-clients-shared'
import { upsertFlowerClient } from './flower-clients'
import { updateBusinessCustomerContact } from './business-customer'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => (
  actor.id
    ? { id: actor.id, kind: 'app_user' as const }
    : { id: 'guest', kind: 'app_user' as const }
)

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Склад цветка не настроен')
  return app.flower
}

function requireOrders(cfg: FlowerConfig) {
  if (
    !cfg.ordersTableId
    || !cfg.orderNumberFieldId
    || !cfg.orderCartFieldId
    || !cfg.orderStatusFieldId
    || !cfg.orderStatusNew
    || !cfg.bouquetsTableId
    || !cfg.bouquetNameFieldId
    || !cfg.bouquetCompositionFieldId
    || !cfg.bouquetCompositionTextFieldId
    || !cfg.bouquetPriceFieldId
    || !cfg.bouquetAvailableFieldId
    || !cfg.orderCreatedAtFieldId
    || !cfg.orderFulfillmentFieldId
    || !cfg.orderDateFieldId
    || !cfg.orderSlotFieldId
    || !cfg.orderClientNameFieldId
    || !cfg.orderClientPhoneFieldId
    || !cfg.orderRecipientOtherFieldId
    || !cfg.orderRecipientNameFieldId
    || !cfg.orderRecipientPhoneFieldId
    || !cfg.orderAddressFieldId
    || !cfg.orderCardTextFieldId
    || !cfg.orderPaymentFieldId
    || !cfg.orderCompositionFieldId
    || !cfg.orderTotalFieldId
    || !cfg.orderSubmissionFieldId
    || !cfg.orderFulfillmentDelivery
    || !cfg.orderFulfillmentPickup
    || !cfg.orderPaymentOnReceive
    || !cfg.orderPaymentTransfer
  ) {
    throw new RowWriteError('denied', 'Онлайн-заказы не настроены')
  }
  return cfg as FlowerConfig & {
    ordersTableId: string
    orderNumberFieldId: string
    orderCreatedAtFieldId: string
    orderFulfillmentFieldId: string
    orderDateFieldId: string
    orderSlotFieldId: string
    orderClientNameFieldId: string
    orderClientPhoneFieldId: string
    orderRecipientOtherFieldId: string
    orderRecipientNameFieldId: string
    orderRecipientPhoneFieldId: string
    orderAddressFieldId: string
    orderCardTextFieldId: string
    orderPaymentFieldId: string
    orderStatusFieldId: string
    orderCartFieldId: string
    orderCompositionFieldId: string
    orderTotalFieldId: string
    orderSubmissionFieldId: string
    orderStatusNew: string
    orderFulfillmentDelivery: string
    orderFulfillmentPickup: string
    orderPaymentOnReceive: string
    orderPaymentTransfer: string
    bouquetsTableId: string
    bouquetNameFieldId: string
    bouquetCompositionFieldId: string
    bouquetCompositionTextFieldId: string
    bouquetPriceFieldId: string
    bouquetAvailableFieldId: string
  }
}

function textOf(raw: unknown, label: string, max = 200) {
  const text = String(raw ?? '').trim()
  if (!text) throw new RowWriteError('invalid', `Укажите ${label}`)
  if (text.length > max) throw new RowWriteError('invalid', `${label}: не больше ${max} символов`)
  return text
}

function optionalText(raw: unknown, max = 200) {
  const text = String(raw ?? '').trim()
  if (text.length > max) throw new RowWriteError('invalid', `Слишком длинный текст (макс. ${max})`)
  return text
}

function asBool(raw: unknown) {
  return raw === true || raw === 'true' || raw === 1 || raw === '1'
}

function calendarDay(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  // Prefer app timezone so Moscow-midnight UTC ISO maps to the civil date.
  const normalized = builderCalendarDate(text, 'date')
  if (normalized) return normalized
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text
  const dmy = text.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  return null
}

function money(value: number) {
  return Math.round((value + 1e-9) * 100) / 100
}

async function countOrders(write: RowTransaction, tableId: string) {
  const found = await write.tx.select({ id: rows.id }).from(rows)
    .where(and(eq(rows.tableId, tableId), isNull(rows.deletedAt)))
  return found.length
}

async function loadBouquet(
  write: RowTransaction,
  cfg: ReturnType<typeof requireOrders>,
  bouquetId: string,
) {
  const row = await lockedRow(write, cfg.bouquetsTableId, bouquetId)
  if (!row) throw new RowWriteError('invalid', 'Букет не найден')
  const data = row.data as Record<string, unknown>
  const name = String(data[cfg.bouquetNameFieldId] ?? 'Букет')
  const price = Number(data[cfg.bouquetPriceFieldId])
  const available = Number(data[cfg.bouquetAvailableFieldId])
  const compositionRaw = data[cfg.bouquetCompositionFieldId]
  const lines = parseFlowerBouquetLines(compositionRaw)
  const compositionText = flowerBouquetClientCompositionText(lines)
    || String(data[cfg.bouquetCompositionTextFieldId] ?? '')
  return {
    row,
    name,
    price: Number.isFinite(price) && price >= 0 ? money(price) : 0,
    available: Number.isFinite(available) ? Math.max(0, Math.trunc(available)) : 0,
    compositionText,
  }
}

/**
 * Place a flower storefront order: validate cart + availability, soft-reserve
 * bouquet «Доступно» when > 0, create order with status «Новый».
 * No stock FIFO write-off (that happens on «Собирается» in PR6).
 *
 * Guest checkout is intentional: the specialized step is gated by a public
 * workflow grant, so we do not call authorizeAppV2Write here.
 */
export async function createFlowerOrder(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  values: Record<string, AppV2Json>,
) {
  const cfg = requireOrders(flower(app))
  const zeroMode = cfg.zeroAvailableMode === 'hide' ? 'hide' : 'preorder'
  const cart = parseFlowerCart(values[cfg.orderCartFieldId])
  if (!cart.items.length) throw new RowWriteError('invalid', 'Добавьте товары в корзину')

  const clientName = textOf(values[cfg.orderClientNameFieldId], 'имя', 120)
  const clientPhone = textOf(values[cfg.orderClientPhoneFieldId], 'телефон', 40)
  const fulfillmentRaw = String(values[cfg.orderFulfillmentFieldId] ?? '')
  const fulfillment = fulfillmentRaw === cfg.orderFulfillmentPickup
    ? cfg.orderFulfillmentPickup
    : fulfillmentRaw === cfg.orderFulfillmentDelivery
      ? cfg.orderFulfillmentDelivery
      : null
  if (!fulfillment) throw new RowWriteError('invalid', 'Выберите доставку или самовывоз')

  const day = calendarDay(String(values[cfg.orderDateFieldId] ?? ''))
  if (!day) throw new RowWriteError('invalid', 'Укажите дату')
  const slot = String(values[cfg.orderSlotFieldId] ?? '').trim()
  const delivery = normalizeFlowerDelivery(cfg.delivery)
  const slotState = flowerOrderSlotsForDay(day, new Date(), delivery).find(entry => entry.slot === slot)
  if (!slot || !slotState || slotState.disabled) {
    throw new RowWriteError('invalid', slotState?.reason || 'Выберите интервал времени')
  }
  const slotMeta = flowerDeliverySlotByLabel(delivery, slot)
  const deliveryFee = fulfillment === cfg.orderFulfillmentDelivery ? (slotMeta?.price ?? 0) : 0

  const recipientOther = asBool(values[cfg.orderRecipientOtherFieldId])
  const recipientName = recipientOther ? textOf(values[cfg.orderRecipientNameFieldId], 'имя получателя', 120) : ''
  const recipientPhone = recipientOther ? textOf(values[cfg.orderRecipientPhoneFieldId], 'телефон получателя', 40) : ''
  const addressRequired = fulfillment === cfg.orderFulfillmentDelivery || recipientOther
  const address = addressRequired
    ? textOf(values[cfg.orderAddressFieldId], 'адрес', 240)
    : optionalText(values[cfg.orderAddressFieldId], 240)

  const cardText = optionalText(values[cfg.orderCardTextFieldId], FLOWER_CARD_TEXT_MAX)
  const paymentRaw = String(values[cfg.orderPaymentFieldId] ?? '')
  const payment = paymentRaw === cfg.orderPaymentTransfer
    ? cfg.orderPaymentTransfer
    : paymentRaw === cfg.orderPaymentOnReceive
      ? cfg.orderPaymentOnReceive
      : null
  if (!payment) throw new RowWriteError('invalid', 'Выберите способ оплаты')

  const submission = optionalText(values[cfg.orderSubmissionFieldId], 120) || cart.requestId || `sub_${Date.now()}`

  // Idempotent replay by submission key.
  const existing = await write.tx.select().from(rows)
    .where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
  for (const row of existing) {
    const data = row.data as Record<string, unknown>
    if (String(data[cfg.orderSubmissionFieldId] ?? '') === submission) {
      return { id: row.id }
    }
  }

  const priced: FlowerCartLine[] = []
  const reserves: { bouquetId: string; qty: number; version: number; available: number }[] = []
  for (const item of cart.items) {
    const kind = item.kind === 'flower' || item.kind === 'goods' ? item.kind : 'bouquet'
    const productId = item.productId || item.bouquetId || ''
    if (kind !== 'bouquet') {
      // Goods / single stems: soft-reserve against nomenclature stock when configured.
      if (cfg.itemsTableId && cfg.itemStockFieldId && cfg.itemNameFieldId) {
        const row = await lockedRow(write, cfg.itemsTableId, productId)
        if (!row) throw new RowWriteError('invalid', 'Товар не найден')
        const data = row.data as Record<string, unknown>
        const name = String(data[cfg.itemNameFieldId] ?? item.name ?? 'Товар')
        const stock = Number(data[cfg.itemStockFieldId])
        const retail = cfg.itemRetailPriceFieldId ? Number(data[cfg.itemRetailPriceFieldId]) : Number(item.price)
        const available = Number.isFinite(stock) ? Math.max(0, Math.trunc(stock)) : 0
        if (available < item.qty) {
          throw new RowWriteError('invalid', `Недостаточно «${name}»: доступно ${available}`)
        }
        // Soft-reserve by writing a lower stock display value is deferred to «Собирается»;
        // here we only validate availability for goods/flowers.
        priced.push({
          productId,
          kind,
          name,
          qty: item.qty,
          price: Number.isFinite(retail) && retail >= 0 ? money(retail) : money(item.price),
          compositionText: item.compositionText || '',
        })
        continue
      }
      priced.push({
        productId,
        kind,
        name: item.name,
        qty: item.qty,
        price: money(item.price),
        compositionText: item.compositionText || '',
      })
      continue
    }
    const bouquet = await loadBouquet(write, cfg, productId)
    if (bouquet.available <= 0) {
      if (zeroMode === 'hide') {
        throw new RowWriteError('invalid', `«${bouquet.name}» сейчас недоступен`)
      }
      // preorder: orderable without soft-reserve
    } else if (bouquet.available < item.qty) {
      throw new RowWriteError('invalid', `Недостаточно «${bouquet.name}»: доступно ${bouquet.available}`)
    } else {
      reserves.push({
        bouquetId: productId,
        qty: item.qty,
        version: bouquet.row.version,
        available: bouquet.available,
      })
    }
    priced.push({
      productId,
      kind: 'bouquet',
      bouquetId: productId,
      name: bouquet.name,
      qty: item.qty,
      price: bouquet.price,
      compositionText: bouquet.compositionText || item.compositionText,
    })
  }

  // Soft-reserve ready stock only (preorder lines leave available at 0).
  for (const item of reserves) {
    const nextAvailable = Math.max(0, item.available - item.qty)
    await updateRow(
      write,
      cfg.bouquetsTableId,
      item.bouquetId,
      { [cfg.bouquetAvailableFieldId]: nextAvailable },
      actorKind(actor),
      { baseVersion: item.version },
    )
  }

  const total = money(flowerCartTotal(priced) + deliveryFee)
  const seq = await countOrders(write, cfg.ordersTableId)
  const number = flowerOrderNumber(seq)
  const compositionSnapshot = [
    ...priced.map(item => `${item.qty}× ${item.name}${item.compositionText ? ` (${item.compositionText})` : ''}`),
    ...(deliveryFee > 0 ? [`Доставка ${deliveryFee} ₽`] : []),
  ].join('; ').slice(0, 500)

  const orderData: Record<string, AppV2Json> = {
    [cfg.orderNumberFieldId]: number,
    [cfg.orderCreatedAtFieldId]: day,
    [cfg.orderFulfillmentFieldId]: fulfillment,
    [cfg.orderDateFieldId]: day,
    [cfg.orderSlotFieldId]: slot,
    [cfg.orderClientNameFieldId]: clientName,
    [cfg.orderClientPhoneFieldId]: clientPhone,
    [cfg.orderRecipientOtherFieldId]: recipientOther,
    [cfg.orderRecipientNameFieldId]: recipientName,
    [cfg.orderRecipientPhoneFieldId]: recipientPhone,
    [cfg.orderAddressFieldId]: address,
    [cfg.orderCardTextFieldId]: cardText,
    [cfg.orderPaymentFieldId]: payment,
    [cfg.orderStatusFieldId]: cfg.orderStatusNew,
    [cfg.orderCartFieldId]: JSON.stringify({ requestId: submission, items: priced }),
    [cfg.orderCompositionFieldId]: compositionSnapshot,
    [cfg.orderTotalFieldId]: total,
    [cfg.orderSubmissionFieldId]: submission,
    ...(cfg.orderDeliveryFeeFieldId ? { [cfg.orderDeliveryFeeFieldId]: deliveryFee } : {}),
  }

  const preferredId = `row_${createHash('sha256').update(`flower-order:${app.id}:${submission}`).digest('hex').slice(0, 22)}`

  let orderId = ''
  try {
    const created = await createRow(write, cfg.ordersTableId, orderData, actorKind(actor), {
      origin: 'runtime',
      id: preferredId,
    })
    orderId = created.id
  } catch (error) {
    if (error instanceof Error && /duplicate|unique/i.test(error.message)) {
      const created = await createRow(write, cfg.ordersTableId, orderData, actorKind(actor), { origin: 'runtime' })
      orderId = created.id
    } else {
      throw error
    }
  }

  if (app.flower?.clientsTableId) {
    await upsertFlowerClient(write, app, actor, {
      name: clientName,
      phone: clientPhone,
      memorable: cart.occasion ? flowerOccasionFromCheckout(cart.occasion) : null,
      recipient: recipientOther && recipientName
        ? { name: recipientName, phone: recipientPhone, address }
        : null,
    })
  }

  if (actor.authenticated && actor.email) {
    await updateBusinessCustomerContact(write.tx, app.workspaceId, actor.email, clientName, clientPhone)
  }

  return { id: orderId }
}
