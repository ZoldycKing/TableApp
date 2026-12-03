/** Flower PR7b: photo confirm + bouquet of the day server helpers. */

import type { Attachment } from '@tableapp/schema'
import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import {
  flowerDayBouquetActive,
  flowerDayBouquetBaseFromLines,
  flowerDayBouquetPrice,
  flowerNewPhotoToken,
  flowerPhotoStatusChoiceName,
  parseFlowerPhotoStatus,
  type FlowerPhotoStatus,
} from './flower-extras-shared'
import {
  flowerBouquetPricing,
  flowerBouquetRoundPrice,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
  type FlowerBouquetLine,
  type FlowerBouquetStockItem,
} from './flower-bouquet-shared'
import { FLOWER_TODAY_DAY } from './flower-today-shared'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Доступно сотруднику и владельцу')
  }
}

function asNumber(raw: unknown, fallback: number) {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : fallback
}

function dayOf(value: unknown) {
  const raw = String(value ?? '').trim()
  if (!raw) return ''
  const plain = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (plain) return plain[0]
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T/)
  return iso ? iso[0].slice(0, 10) : raw.slice(0, 10)
}

function photoStatusId(cfg: FlowerConfig, status: Exclude<FlowerPhotoStatus, 'none'>) {
  if (status === 'sent' && cfg.orderPhotoStatusSent) return cfg.orderPhotoStatusSent
  if (status === 'confirmed' && cfg.orderPhotoStatusConfirmed) return cfg.orderPhotoStatusConfirmed
  if (status === 'change' && cfg.orderPhotoStatusChange) return cfg.orderPhotoStatusChange
  return flowerPhotoStatusChoiceName(status)
}

function normalizePhotos(raw: unknown): Attachment[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap(item => {
    if (!item || typeof item !== 'object') return []
    const rec = item as {
      id?: unknown
      key?: unknown
      name?: unknown
      mime?: unknown
      size?: unknown
      width?: unknown
      height?: unknown
      scanStatus?: unknown
    }
    const key = String(rec.key || '')
    if (!key) return []
    const width = typeof rec.width === 'number' && rec.width > 0 ? rec.width : null
    const height = typeof rec.height === 'number' && rec.height > 0 ? rec.height : null
    const scan = rec.scanStatus
    const scanStatus = scan === 'clean' || scan === 'infected' || scan === 'pending' || scan === 'skipped'
      ? scan
      : undefined
    return [{
      id: String(rec.id || key),
      key,
      name: String(rec.name || 'photo.jpg'),
      mime: String(rec.mime || 'image/jpeg'),
      size: Number(rec.size) || 0,
      width,
      height,
      ...(scanStatus ? { scanStatus } : {}),
    }]
  })
}

export type FlowerPhotoPublicDto = {
  number: string
  slot: string
  date: string
  pickup: boolean
  photoKey: string | null
  status: FlowerPhotoStatus
  comment: string
  shopName: string
}

type TxOnly = { tx: RowTransaction['tx'] }

/** Load order photo page by unguessable token (no auth). */
export async function loadFlowerPhotoByToken(
  write: TxOnly,
  app: AppV2,
  token: string,
): Promise<FlowerPhotoPublicDto | null> {
  const cfg = app.flower
  if (!cfg?.ordersTableId || !cfg.orderPhotoTokenFieldId || !token.trim()) return null
  const found = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
  const row = found.find(item => String((item.data as Record<string, unknown>)[cfg.orderPhotoTokenFieldId!] ?? '') === token)
  if (!row) return null
  const data = row.data as Record<string, unknown>
  const photos = cfg.orderPhotoFieldId ? normalizePhotos(data[cfg.orderPhotoFieldId]) : []
  const statusRaw = cfg.orderPhotoStatusFieldId ? String(data[cfg.orderPhotoStatusFieldId] ?? '') : ''
  let status = parseFlowerPhotoStatus(statusRaw)
  if (status === 'none' && statusRaw) {
    if (cfg.orderPhotoStatusSent && statusRaw === cfg.orderPhotoStatusSent) status = 'sent'
    else if (cfg.orderPhotoStatusConfirmed && statusRaw === cfg.orderPhotoStatusConfirmed) status = 'confirmed'
    else if (cfg.orderPhotoStatusChange && statusRaw === cfg.orderPhotoStatusChange) status = 'change'
  }
  const fulfillmentId = cfg.orderFulfillmentFieldId ? String(data[cfg.orderFulfillmentFieldId] ?? '') : ''
  const pickup = Boolean(
    cfg.orderFulfillmentPickup && fulfillmentId === cfg.orderFulfillmentPickup,
  )
  const dateRaw = cfg.orderDateFieldId ? String(data[cfg.orderDateFieldId] ?? '') : ''
  const dateMatch = dateRaw.match(/^(\d{4}-\d{2}-\d{2})/)
  return {
    number: cfg.orderNumberFieldId ? String(data[cfg.orderNumberFieldId] ?? '') : '',
    slot: cfg.orderSlotFieldId ? String(data[cfg.orderSlotFieldId] ?? '') : '',
    date: dateMatch?.[1] || dateRaw.slice(0, 10),
    pickup,
    photoKey: photos[0]?.key ?? null,
    status,
    comment: cfg.orderPhotoCommentFieldId ? String(data[cfg.orderPhotoCommentFieldId] ?? '') : '',
    shopName: cfg.shopName || 'Цветочный магазин',
  }
}

/** Owner saves assembled bouquet photo and issues/refreshes client link. */
export async function saveFlowerOrderPhoto(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  orderId: string,
  photos: unknown,
  options?: { refreshToken?: boolean },
) {
  team(actor)
  const cfg = app.flower
  if (!cfg?.ordersTableId || !cfg.orderPhotoFieldId || !cfg.orderPhotoTokenFieldId || !cfg.orderPhotoStatusFieldId) {
    throw new RowWriteError('denied', 'Подтверждение фото не настроено')
  }
  const current = await lockedRow(write, cfg.ordersTableId, orderId)
  if (!current || current.deletedAt) throw new RowWriteError('missing', 'Заказ недоступен')
  const data = current.data as Record<string, unknown>
  const statusId = cfg.orderStatusFieldId ? String(data[cfg.orderStatusFieldId] ?? '') : ''
  const allowed = statusId === cfg.orderStatusCollecting || statusId === cfg.orderStatusReady
  if (!allowed) throw new RowWriteError('invalid', 'Фото можно загрузить, когда заказ собирается или готов')
  const list = normalizePhotos(photos)
  if (!list.length) throw new RowWriteError('invalid', 'Добавьте фото букета')
  const existing = String(data[cfg.orderPhotoTokenFieldId] ?? '').trim()
  const token = options?.refreshToken || !existing ? flowerNewPhotoToken() : existing
  const patch: Record<string, AppV2Json> = {
    [cfg.orderPhotoFieldId]: list as unknown as AppV2Json,
    [cfg.orderPhotoTokenFieldId]: token,
    [cfg.orderPhotoStatusFieldId]: photoStatusId(cfg, 'sent'),
  }
  if (cfg.orderPhotoCommentFieldId) patch[cfg.orderPhotoCommentFieldId] = ''
  const auth = authorizeAppV2Write(app, actor, {
    operation: 'update',
    row: { id: orderId, tableId: cfg.ordersTableId, values: data as Record<string, AppV2Json> },
    values: patch,
  })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)
  await updateRow(write, cfg.ordersTableId, orderId, patch, actorKind(actor))
  return { token }
}

/** Client confirms or requests change (token gate, no auth). */
export async function respondFlowerOrderPhoto(
  write: RowTransaction,
  app: AppV2,
  token: string,
  decision: 'confirmed' | 'change',
  comment: string,
) {
  const cfg = app.flower
  if (!cfg?.ordersTableId || !cfg.orderPhotoTokenFieldId || !cfg.orderPhotoStatusFieldId) {
    throw new RowWriteError('denied', 'Подтверждение фото не настроено')
  }
  if (!token.trim()) throw new RowWriteError('missing', 'Ссылка недействительна')
  const found = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.ordersTableId), isNull(rows.deletedAt)))
  const row = found.find(item => String((item.data as Record<string, unknown>)[cfg.orderPhotoTokenFieldId!] ?? '') === token)
  if (!row) throw new RowWriteError('missing', 'Ссылка недействительна')
  const data = row.data as Record<string, unknown>
  const current = parseFlowerPhotoStatus(cfg.orderPhotoStatusFieldId ? data[cfg.orderPhotoStatusFieldId] : '')
  if (current === 'confirmed' || current === 'change') {
    return { status: current }
  }
  if (decision === 'change') {
    const note = comment.trim()
    if (!note) throw new RowWriteError('invalid', 'Напишите, что изменить')
    if (note.length > 2000) throw new RowWriteError('invalid', 'Комментарий слишком длинный')
  }
  const patch: Record<string, AppV2Json> = {
    [cfg.orderPhotoStatusFieldId]: photoStatusId(cfg, decision),
  }
  if (cfg.orderPhotoCommentFieldId) {
    patch[cfg.orderPhotoCommentFieldId] = decision === 'change' ? comment.trim() : ''
  }
  // Public token write: authorize as system-style update via locked row without actor roles.
  // Use a synthetic app_user only when we need linkAttachments; here patch is text fields.
  await updateRow(write, cfg.ordersTableId, row.id, patch, { id: null, kind: 'system' })
  return { status: decision }
}

export type FlowerDayBouquetSuggestLine = FlowerBouquetLine & {
  cost: number
  stock: number
  /** Unit retail (витрина) when known; else 0 → fall back to cost×markup. */
  retail: number
  ageDays: number
  /** Freshness «Скоро продать» → «старая партия» badge. */
  soon: boolean
}

export type FlowerBouquetStockPickKind = 'flower' | 'greenery' | 'wrap'

export type FlowerBouquetStockPickItem = {
  id: string
  name: string
  stock: number
  cost: number
  retail: number
  ageDays: number
  soon: boolean
  kind: FlowerBouquetStockPickKind
}

function bouquetAgeDays(cfg: NonNullable<AppV2['flower']>, data: Record<string, unknown>) {
  const stored = Math.max(0, Math.trunc(asNumber(data[cfg.itemAgeFieldId], 0)))
  if (stored > 0) return stored
  if (!cfg.itemOldestFieldId) return 0
  const raw = String(data[cfg.itemOldestFieldId] ?? '')
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return 0
  const oldest = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  const todayMatch = FLOWER_TODAY_DAY.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!todayMatch) return 0
  const today = Date.UTC(Number(todayMatch[1]), Number(todayMatch[2]) - 1, Number(todayMatch[3]))
  return Math.max(0, Math.round((today - oldest) / 86_400_000))
}

function bouquetPickKind(
  cfg: NonNullable<AppV2['flower']>,
  data: Record<string, unknown>,
): FlowerBouquetStockPickKind | null {
  const typeRaw = cfg.itemTypeFieldId ? String(data[cfg.itemTypeFieldId] ?? '') : ''
  const isFlower = typeRaw === cfg.typeFlower || typeRaw === 'Цветок'
  const isGreen = typeRaw === cfg.typeGreen || typeRaw === 'Зелень'
  const isPack = typeRaw === cfg.typePack || typeRaw === 'Упаковка'
  if (isFlower) return 'flower'
  if (isGreen) return 'greenery'
  if (!isPack) return null
  const name = String(data[cfg.itemNameFieldId] ?? '')
  const category = cfg.itemCatalogCategoryFieldId
    ? String(data[cfg.itemCatalogCategoryFieldId] ?? '').trim()
    : ''
  // Exclude non-bouquet goods (vases, candles, toys…) even when typed as Упаковка.
  if (/ваза|свеч|кружк|мишк|зайч|конфет|макарон|открытк|шар |^шар|набор конфет/i.test(name)) return null
  if (/ваз|свеч|кружк|игруш|сладост|открыт|шар/i.test(category)) return null
  return 'wrap'
}

async function loadBouquetStockCatalog(write: TxOnly, app: AppV2): Promise<FlowerBouquetStockPickItem[]> {
  const cfg = app.flower
  if (!cfg?.itemsTableId) return []
  const itemRows = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.itemsTableId), isNull(rows.deletedAt)))
  const batchRows = cfg.batchesTableId
    ? await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.batchesTableId), isNull(rows.deletedAt)))
    : []
  const remainingByItem = new Map<string, number>()
  for (const batch of batchRows) {
    const data = batch.data as Record<string, unknown>
    const linked = data[cfg.batchItemFieldId]
    const ids = Array.isArray(linked) ? linked.map(String) : typeof linked === 'string' ? [linked] : []
    const rem = asNumber(data[cfg.batchRemainingFieldId], 0)
    if (!(rem > 0)) continue
    for (const id of ids) remainingByItem.set(id, (remainingByItem.get(id) ?? 0) + rem)
  }
  const markup = cfg.defaultMarkupPercent ?? 100
  const kindOrder = { flower: 0, greenery: 1, wrap: 2 } as const
  return itemRows
    .map(row => {
      const data = row.data as Record<string, unknown>
      const kind = bouquetPickKind(cfg, data)
      if (!kind) return null
      const freshness = cfg.itemFreshnessFieldId ? String(data[cfg.itemFreshnessFieldId] ?? '') : ''
      const stock = remainingByItem.get(row.id) ?? asNumber(data[cfg.itemStockFieldId], 0)
      const cost = Math.max(0, asNumber(data[cfg.itemCostFieldId], 0))
      const retailRaw = cfg.itemRetailPriceFieldId ? asNumber(data[cfg.itemRetailPriceFieldId], 0) : 0
      const retail = retailRaw > 0 ? retailRaw : flowerBouquetRoundPrice(cost * (1 + markup / 100))
      return {
        id: row.id,
        name: String(data[cfg.itemNameFieldId] ?? 'Позиция'),
        stock,
        cost,
        retail,
        ageDays: bouquetAgeDays(cfg, data),
        soon: Boolean(cfg.freshnessSoon) && freshness === cfg.freshnessSoon,
        kind,
      } satisfies FlowerBouquetStockPickItem
    })
    .filter((item): item is FlowerBouquetStockPickItem => item != null && item.stock > 0)
    .sort((a, b) => (
      kindOrder[a.kind] - kindOrder[b.kind]
      || Number(b.soon) - Number(a.soon)
      || b.ageDays - a.ageDays
      || a.name.localeCompare(b.name, 'ru')
    ))
}

/** All in-stock nomenclature rows for bouquet composition pickers. */
export async function listFlowerBouquetStockItems(write: TxOnly, app: AppV2) {
  if (!app.flower?.itemsTableId) throw new RowWriteError('denied', 'Склад не настроен')
  return loadBouquetStockCatalog(write, app)
}

/** Suggest day-bouquet lines from soon-to-sell items (oldest batches first via item age). */
export async function suggestFlowerDayBouquet(
  write: TxOnly,
  app: AppV2,
  seedItemId?: string,
): Promise<{ lines: FlowerDayBouquetSuggestLine[]; basePrice: number; discount: number; name: string }> {
  const cfg = app.flower
  if (!cfg?.itemsTableId || !cfg.bouquetsTableId) throw new RowWriteError('denied', 'Букеты не настроены')
  const catalog = await loadBouquetStockCatalog(write, app)
  const soon = catalog.filter(item => item.soon)
  const picked: FlowerBouquetStockPickItem[] = []
  if (seedItemId) {
    const seed = catalog.find(item => item.id === seedItemId)
    if (seed && seed.stock > 0) picked.push(seed)
  }
  for (const item of soon) {
    if (picked.some(entry => entry.id === item.id)) continue
    if (picked.length >= 4) break
    picked.push(item)
  }
  if (!picked.length) {
    // Fallback: any in-stock item so the builder can open even without «Скоро продать».
    for (const item of catalog) {
      if (picked.length >= 3) break
      picked.push(item)
    }
  }
  if (!picked.length) throw new RowWriteError('invalid', 'На складе нет позиций с остатком')

  const lines: FlowerDayBouquetSuggestLine[] = picked.map(item => ({
    itemId: item.id,
    name: item.name,
    qty: Math.min(3, Math.max(1, Math.floor(item.stock))),
    cost: item.cost,
    retail: item.retail,
    stock: item.stock,
    ageDays: item.ageDays,
    soon: item.soon,
  }))
  return {
    lines,
    basePrice: flowerDayBouquetBaseFromLines(lines, cfg.defaultMarkupPercent ?? 100),
    discount: 20,
    name: 'Букет дня',
  }
}

/** Create or replace today's bouquet of the day. */
export async function saveFlowerDayBouquet(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  input: {
    name: string
    lines: FlowerBouquetLine[]
    discountPercent: number
    basePrice?: number | null
  },
) {
  team(actor)
  const cfg = app.flower
  if (!cfg?.bouquetsTableId || !cfg.bouquetNameFieldId || !cfg.bouquetCompositionFieldId || !cfg.bouquetDayDateFieldId) {
    throw new RowWriteError('denied', 'Букет дня не настроен')
  }
  const name = input.name.trim() || 'Букет дня'
  const lines = input.lines.filter(line => line.itemId && line.qty > 0)
  if (!lines.length) throw new RowWriteError('invalid', 'Добавьте состав букета дня')
  const discount = Math.min(90, Math.max(0, Number.isFinite(input.discountPercent) ? input.discountPercent : 20))

  const catalog = await loadBouquetStockCatalog(write, app)
  const byId = new Map(catalog.map(item => [item.id, item]))
  const stockById = new Map<string, FlowerBouquetStockItem>()
  const pricedLines: { qty: number; cost: number; retail: number }[] = []
  for (const line of lines) {
    const item = byId.get(line.itemId)
    if (!item) throw new RowWriteError('invalid', 'Позиция состава не найдена')
    stockById.set(line.itemId, {
      id: item.id,
      name: item.name,
      cost: item.cost,
      stock: item.stock,
    })
    pricedLines.push({ qty: line.qty, cost: item.cost, retail: item.retail })
  }
  const priced = flowerBouquetPricing({
    lines,
    stockById,
    markupPercent: cfg.defaultMarkupPercent ?? 100,
    manualPrice: false,
    priceOverride: null,
  })
  const retailBase = flowerDayBouquetBaseFromLines(pricedLines, cfg.defaultMarkupPercent ?? 100)
  const basePrice = input.basePrice != null && Number.isFinite(input.basePrice) && input.basePrice! >= 0
    ? input.basePrice!
    : retailBase
  const salePrice = flowerDayBouquetPrice(basePrice, discount)

  const patch: Record<string, AppV2Json> = {
    [cfg.bouquetNameFieldId]: name,
    [cfg.bouquetCompositionFieldId]: serializeFlowerBouquetLines(lines),
    [cfg.bouquetCompositionTextFieldId!]: priced.compositionText,
    [cfg.bouquetCostFieldId!]: priced.cost,
    [cfg.bouquetMarkupFieldId!]: priced.markupPercent,
    [cfg.bouquetPriceFieldId!]: salePrice,
    [cfg.bouquetManualPriceFieldId!]: true,
    [cfg.bouquetMarginFieldId!]: salePrice - priced.cost,
    [cfg.bouquetAvailableFieldId!]: priced.available,
    [cfg.bouquetShortfallFieldId!]: priced.shortfall ? `Не хватает: ${priced.shortfall}` : '',
    [cfg.bouquetDayDateFieldId]: FLOWER_TODAY_DAY,
  }
  if (cfg.bouquetDayDiscountFieldId) patch[cfg.bouquetDayDiscountFieldId] = discount
  if (cfg.bouquetBasePriceFieldId) patch[cfg.bouquetBasePriceFieldId] = basePrice
  if (cfg.bouquetOccasionsFieldId) patch[cfg.bouquetOccasionsFieldId] = '["none"]'

  const bouquetRows = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.bouquetsTableId), isNull(rows.deletedAt)))
  const existing = bouquetRows.find(row => flowerDayBouquetActive(dayOf((row.data as Record<string, unknown>)[cfg.bouquetDayDateFieldId!])))

  if (existing) {
    const auth = authorizeAppV2Write(app, actor, {
      operation: 'update',
      row: { id: existing.id, tableId: cfg.bouquetsTableId, values: existing.data as Record<string, AppV2Json> },
      values: patch,
    })
    if (!auth.ok) throw new RowWriteError('denied', auth.error)
    await updateRow(write, cfg.bouquetsTableId, existing.id, patch, actorKind(actor))
    return { id: existing.id }
  }

  const auth = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.bouquetsTableId, values: patch })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)
  const created = await createRow(write, cfg.bouquetsTableId, patch, actorKind(actor), { origin: 'runtime' })
  return { id: created.id }
}

export { parseFlowerBouquetLines }
