import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import {
  flowerBouquetPricing,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
  type FlowerBouquetLine,
  type FlowerBouquetStockItem,
} from './flower-bouquet-shared'
import { consumeFlowerBatchesFifo, openFlowerBatchesForItem } from './flower-fifo'
import { upsertFlowerClient } from './flower-clients'
import { FLOWER_SALE_DEFAULT_NAME } from './flower-sale-shared'
import { createRow, lockedRow, RowWriteError, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Склад цветка не настроен')
  return app.flower
}

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Продажа доступна сотруднику и владельцу')
  }
}

function requireSales(cfg: FlowerConfig) {
  if (
    !cfg.salesTableId
    || !cfg.saleNameFieldId
    || !cfg.saleCompositionFieldId
    || !cfg.typeSale
  ) {
    throw new RowWriteError('denied', 'Продажи не настроены')
  }
  return cfg as FlowerConfig & {
    salesTableId: string
    saleNameFieldId: string
    saleCompositionFieldId: string
    saleCompositionTextFieldId: string
    saleCostFieldId: string
    saleMarkupFieldId: string
    salePriceFieldId: string
    saleManualPriceFieldId: string
    saleMarginFieldId: string
    salePaymentFieldId: string
    saleDateFieldId: string
    saleSellerFieldId: string
    typeSale: string
    paymentCash: string
    paymentCard: string
    paymentTransfer: string
  }
}

function asNumber(raw: unknown, fallback: number) {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : fallback
}

function asBool(raw: unknown) {
  return raw === true || raw === 'true' || raw === 1 || raw === '1'
}

function calendarDay(raw: string): string | null {
  const text = raw.trim()
  const ymd = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`
  const dmy = text.match(/^(\d{2})\.(\d{2})\.(\d{4})/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  const iso = Date.parse(text)
  if (!Number.isFinite(iso)) return null
  const date = new Date(iso)
  const yyyy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

function normalizeDate(raw: unknown): string {
  const text = String(raw ?? '').trim()
  const day = calendarDay(text)
  if (!day) throw new RowWriteError('invalid', 'Укажите дату продажи')
  return day
}

function paymentChoiceId(cfg: ReturnType<typeof requireSales>, raw: unknown): string {
  const value = typeof raw === 'string' ? raw.trim() : ''
  if (!value) throw new RowWriteError('invalid', 'Выберите способ оплаты')
  if (value === cfg.paymentCash || value === cfg.paymentCard || value === cfg.paymentTransfer) return value
  throw new RowWriteError('invalid', 'Неизвестный способ оплаты')
}

async function stockMap(write: RowTransaction, cfg: FlowerConfig, itemIds: string[]) {
  const unique = [...new Set(itemIds)]
  const map = new Map<string, FlowerBouquetStockItem>()
  if (!unique.length) return map
  const found = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.itemsTableId), inArray(rows.id, unique), isNull(rows.deletedAt)))
  const onHand = new Map<string, number>()
  for (const itemId of unique) {
    const batches = await openFlowerBatchesForItem(write, cfg, itemId)
    const sum = batches.reduce((total, row) => total + Number((row.data as Record<string, unknown>)[cfg.batchRemainingFieldId] || 0), 0)
    onHand.set(itemId, Number.isFinite(sum) && sum > 0 ? sum : 0)
  }
  for (const row of found) {
    const data = row.data as Record<string, unknown>
    const cost = asNumber(data[cfg.itemCostFieldId], 0)
    const stock = onHand.get(row.id) ?? 0
    map.set(row.id, {
      id: row.id,
      name: String(data[cfg.itemNameFieldId] ?? 'Позиция'),
      cost: cost >= 0 ? cost : 0,
      stock: stock >= 0 ? stock : 0,
    })
  }
  return map
}

/**
 * Create a counter sale: sale row + FIFO stock write-off (movement kind «Продажа»)
 * for every composition line, atomically.
 */
export async function createFlowerSale(write: RowTransaction, app: AppV2, actor: AppV2Actor, values: Record<string, AppV2Json>) {
  team(actor)
  const cfg = requireSales(flower(app))

  const nameRaw = String(values[cfg.saleNameFieldId] ?? '').trim()
  const name = nameRaw || FLOWER_SALE_DEFAULT_NAME
  const lines = parseFlowerBouquetLines(values[cfg.saleCompositionFieldId])
  if (!lines.length) throw new RowWriteError('invalid', 'Добавьте хотя бы одну позицию в букет')

  const markup = asNumber(values[cfg.saleMarkupFieldId], cfg.defaultMarkupPercent ?? 100)
  const manualPrice = asBool(values[cfg.saleManualPriceFieldId])
  const priceOverride = manualPrice ? asNumber(values[cfg.salePriceFieldId], NaN) : null
  if (manualPrice && !(priceOverride != null && Number.isFinite(priceOverride) && priceOverride >= 0)) {
    throw new RowWriteError('invalid', 'Укажите ручную цену')
  }

  const date = normalizeDate(values[cfg.saleDateFieldId] ?? '2026-12-03')
  const paymentId = paymentChoiceId(cfg, values[cfg.salePaymentFieldId])
  const sellerRaw = (actor.name || '').trim()
  const seller = sellerRaw.includes('@')
    ? 'Сотрудник'
    : (sellerRaw.split(/\s+/u)[0] || 'Сотрудник')

  const stockById = await stockMap(write, cfg, lines.map(line => line.itemId))
  for (const line of lines) {
    if (!stockById.has(line.itemId)) throw new RowWriteError('invalid', 'Позиция состава не найдена на складе')
    const stock = stockById.get(line.itemId)!
    if (!(line.qty > 0) || !Number.isInteger(line.qty)) {
      throw new RowWriteError('invalid', `Количество для «${stock.name}» должно быть целым числом больше нуля`)
    }
    if (line.qty > stock.stock) {
      throw new RowWriteError('invalid', `Нельзя продать больше остатка («${stock.name}»: ${stock.stock} шт.)`)
    }
  }

  const priced = flowerBouquetPricing({
    lines,
    stockById,
    markupPercent: markup,
    manualPrice,
    priceOverride,
  })

  const flowerCfg = flower(app)
  const walkInName = flowerCfg.saleClientNameFieldId ? String(values[flowerCfg.saleClientNameFieldId] ?? '').trim() : ''
  const walkInPhone = flowerCfg.saleClientPhoneFieldId ? String(values[flowerCfg.saleClientPhoneFieldId] ?? '').trim() : ''

  const saleData: Record<string, AppV2Json> = {
    [cfg.saleNameFieldId]: name.slice(0, 200),
    [cfg.saleCompositionFieldId]: serializeFlowerBouquetLines(lines),
    [cfg.saleCompositionTextFieldId]: priced.clientCompositionText || priced.compositionText,
    [cfg.saleCostFieldId]: priced.cost,
    [cfg.saleMarkupFieldId]: priced.markupPercent,
    [cfg.salePriceFieldId]: priced.price,
    [cfg.saleManualPriceFieldId]: manualPrice,
    [cfg.saleMarginFieldId]: priced.margin,
    [cfg.salePaymentFieldId]: paymentId,
    [cfg.saleDateFieldId]: date,
    [cfg.saleSellerFieldId]: seller,
    ...(flowerCfg.saleClientNameFieldId ? { [flowerCfg.saleClientNameFieldId]: walkInName.slice(0, 120) } : {}),
    ...(flowerCfg.saleClientPhoneFieldId ? { [flowerCfg.saleClientPhoneFieldId]: walkInPhone.slice(0, 40) } : {}),
  }

  const auth = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.salesTableId, values: saleData })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)

  const sale = await createRow(write, cfg.salesTableId, saleData, actorKind(actor), { origin: 'runtime' })

  const namedLines: FlowerBouquetLine[] = lines.map(line => ({
    ...line,
    name: stockById.get(line.itemId)?.name || line.name,
  }))

  const first = namedLines[0]!
  const movementAuth = authorizeAppV2Write(app, actor, {
    operation: 'create',
    tableId: cfg.movementsTableId,
    values: {
      [cfg.movementNameFieldId]: `Продажа · ${first.name || 'Позиция'}`,
      [cfg.movementKindFieldId]: cfg.typeSale,
      [cfg.movementItemFieldId]: [first.itemId],
      [cfg.movementBatchFieldId]: [],
      [cfg.movementQtyFieldId]: -first.qty,
      [cfg.movementDateFieldId]: date,
      [cfg.movementNoteFieldId]: name,
      [cfg.movementReasonFieldId]: null,
      [cfg.movementCostFieldId]: 0,
      [cfg.movementAuthorFieldId]: seller,
    },
  })
  if (!movementAuth.ok) throw new RowWriteError('denied', movementAuth.error)

  for (const line of namedLines) {
    await consumeFlowerBatchesFifo(write, cfg, actor, {
      itemId: line.itemId,
      qty: line.qty,
      kindChoiceId: cfg.typeSale,
      movementName: `Продажа · ${line.name || 'Позиция'}`,
      date,
      note: name,
      reasonChoiceId: null,
      author: seller,
    })
  }

  if (walkInPhone && flowerCfg.clientsTableId) {
    await upsertFlowerClient(write, app, actor, {
      name: walkInName || 'Клиент',
      phone: walkInPhone,
    })
  }

  return { id: sale.id, price: priced.price, cost: priced.cost, margin: priced.margin, name }
}
