import type { AppV2, AppV2Actor, AppV2Json } from '@tableapp/schema/app-v2'
import { authorizeAppV2Write } from '@tableapp/schema/app-v2'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import { rows } from '@tableapp/db'
import { createRow, lockedRow, RowWriteError, updateRow, type RowTransaction } from './row-mutations'
import {
  flowerBouquetPricing,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
  type FlowerBouquetLine,
  type FlowerBouquetStockItem,
} from './flower-bouquet-shared'

export {
  flowerBouquetCompositionText,
  flowerBouquetMoney,
  flowerBouquetPricing,
  flowerBouquetRoundPrice,
  parseFlowerBouquetLines,
  serializeFlowerBouquetLines,
} from './flower-bouquet-shared'

type FlowerConfig = NonNullable<AppV2['flower']>

const actorKind = (actor: AppV2Actor) => ({ id: actor.id!, kind: 'app_user' as const })

function flower(app: AppV2): FlowerConfig {
  if (!app.flower) throw new RowWriteError('denied', 'Букеты не настроены')
  return app.flower
}

function team(actor: AppV2Actor) {
  if (!actor.authenticated || !actor.id) throw new RowWriteError('denied', 'Для изменения данных нужно войти')
  if (!actor.roleIds.includes('owner') && !actor.roleIds.includes('staff')) {
    throw new RowWriteError('denied', 'Букеты доступны сотруднику и владельцу')
  }
}

function requireBouquets(cfg: FlowerConfig) {
  if (!cfg.bouquetsTableId || !cfg.bouquetNameFieldId || !cfg.bouquetCompositionFieldId) {
    throw new RowWriteError('denied', 'Таблица букетов не настроена')
  }
  return cfg as FlowerConfig & {
    bouquetsTableId: string
    bouquetNameFieldId: string
    bouquetCompositionFieldId: string
    bouquetCompositionTextFieldId: string
    bouquetCostFieldId: string
    bouquetMarkupFieldId: string
    bouquetPriceFieldId: string
    bouquetManualPriceFieldId: string
    bouquetMarginFieldId: string
    bouquetAvailableFieldId: string
    bouquetShortfallFieldId: string
  }
}

function asNumber(raw: unknown, fallback: number) {
  const n = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(',', '.'))
  return Number.isFinite(n) ? n : fallback
}

function asBool(raw: unknown) {
  return raw === true || raw === 'true' || raw === 1 || raw === '1'
}

async function stockMap(write: RowTransaction, cfg: FlowerConfig, itemIds: string[]) {
  const unique = [...new Set(itemIds)]
  const map = new Map<string, FlowerBouquetStockItem>()
  if (!unique.length) return map
  const found = await write.tx.select().from(rows).where(and(eq(rows.tableId, cfg.itemsTableId), inArray(rows.id, unique), isNull(rows.deletedAt)))
  for (const row of found) {
    const data = row.data as Record<string, unknown>
    const cost = asNumber(data[cfg.itemCostFieldId], 0)
    const stock = asNumber(data[cfg.itemStockFieldId], 0)
    map.set(row.id, {
      id: row.id,
      name: String(data[cfg.itemNameFieldId] ?? 'Позиция'),
      cost: cost >= 0 ? cost : 0,
      stock: stock >= 0 ? stock : 0,
    })
  }
  return map
}

function parseBouquetForm(values: Record<string, AppV2Json>, cfg: ReturnType<typeof requireBouquets>) {
  const name = String(values[cfg.bouquetNameFieldId] ?? '').trim()
  if (!name) throw new RowWriteError('invalid', 'Укажите название букета')
  const lines = parseFlowerBouquetLines(values[cfg.bouquetCompositionFieldId])
  if (!lines.length) throw new RowWriteError('invalid', 'Добавьте хотя бы одну позицию в состав')
  const markup = asNumber(values[cfg.bouquetMarkupFieldId], cfg.defaultMarkupPercent ?? 100)
  const manualPrice = asBool(values[cfg.bouquetManualPriceFieldId])
  const priceOverride = manualPrice ? asNumber(values[cfg.bouquetPriceFieldId], NaN) : null
  if (manualPrice && !(priceOverride != null && Number.isFinite(priceOverride) && priceOverride >= 0)) {
    throw new RowWriteError('invalid', 'Укажите ручную цену')
  }
  return { name, lines, markup, manualPrice, priceOverride }
}

async function computedValues(
  write: RowTransaction,
  cfg: ReturnType<typeof requireBouquets>,
  input: { name: string; lines: FlowerBouquetLine[]; markup: number; manualPrice: boolean; priceOverride: number | null },
) {
  const stockById = await stockMap(write, cfg, input.lines.map(line => line.itemId))
  for (const line of input.lines) {
    if (!stockById.has(line.itemId)) throw new RowWriteError('invalid', 'Позиция состава не найдена на складе')
  }
  const priced = flowerBouquetPricing({
    lines: input.lines,
    stockById,
    markupPercent: input.markup,
    manualPrice: input.manualPrice,
    priceOverride: input.priceOverride,
  })
  const shortfallLabel = priced.shortfall ? `Не хватает: ${priced.shortfall}` : ''
  return {
    [cfg.bouquetNameFieldId]: input.name,
    [cfg.bouquetCompositionFieldId]: serializeFlowerBouquetLines(input.lines),
    [cfg.bouquetCompositionTextFieldId]: priced.compositionText,
    [cfg.bouquetCostFieldId]: priced.cost,
    [cfg.bouquetMarkupFieldId]: priced.markupPercent,
    [cfg.bouquetPriceFieldId]: priced.price,
    [cfg.bouquetManualPriceFieldId]: input.manualPrice,
    [cfg.bouquetMarginFieldId]: priced.margin,
    [cfg.bouquetAvailableFieldId]: priced.available,
    [cfg.bouquetShortfallFieldId]: shortfallLabel,
  } satisfies Record<string, AppV2Json>
}

function extrasFromForm(cfg: FlowerConfig, values: Record<string, AppV2Json>, pricedPrice: number) {
  const extras: Record<string, AppV2Json> = {}
  if (cfg.bouquetOccasionsFieldId) {
    extras[cfg.bouquetOccasionsFieldId] = String(values[cfg.bouquetOccasionsFieldId] ?? '[]')
  }
  if (cfg.bouquetDayDateFieldId) {
    extras[cfg.bouquetDayDateFieldId] = String(values[cfg.bouquetDayDateFieldId] ?? '').trim() || null
  }
  if (cfg.bouquetDayDiscountFieldId) {
    const discount = asNumber(values[cfg.bouquetDayDiscountFieldId], 20)
    extras[cfg.bouquetDayDiscountFieldId] = Math.min(90, Math.max(0, discount))
  }
  if (cfg.bouquetBasePriceFieldId) {
    const base = asNumber(values[cfg.bouquetBasePriceFieldId], pricedPrice)
    extras[cfg.bouquetBasePriceFieldId] = base >= 0 ? base : pricedPrice
  }
  return extras
}

/** Create a bouquet tech card with validated composition and priced fields. */
export async function createFlowerBouquet(write: RowTransaction, app: AppV2, actor: AppV2Actor, values: Record<string, AppV2Json>) {
  team(actor)
  const cfg = requireBouquets(flower(app))
  const parsed = parseBouquetForm(values, cfg)
  const data = {
    ...await computedValues(write, cfg, parsed),
    ...extrasFromForm(flower(app), values, asNumber(values[cfg.bouquetPriceFieldId], 0)),
  }
  // Recompute price into extras base when day fields set after priced compute.
  if (cfg.bouquetPriceFieldId && data[cfg.bouquetPriceFieldId] != null) {
    Object.assign(data, extrasFromForm(flower(app), values, asNumber(data[cfg.bouquetPriceFieldId], 0)))
  }
  const auth = authorizeAppV2Write(app, actor, { operation: 'create', tableId: cfg.bouquetsTableId, values: data })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)
  return createRow(write, cfg.bouquetsTableId, data, actorKind(actor), { origin: 'runtime' })
}

/** Update an existing bouquet tech card. */
export async function updateFlowerBouquet(
  write: RowTransaction,
  app: AppV2,
  actor: AppV2Actor,
  values: Record<string, AppV2Json>,
  bouquetId: string | undefined,
) {
  team(actor)
  const cfg = requireBouquets(flower(app))
  if (!bouquetId) throw new RowWriteError('invalid', 'Откройте букет для редактирования')
  const current = await lockedRow(write, cfg.bouquetsTableId, bouquetId)
  if (!current || current.deletedAt) throw new RowWriteError('missing', 'Букет недоступен')
  const parsed = parseBouquetForm(values, cfg)
  const computed = await computedValues(write, cfg, parsed)
  const data = {
    ...computed,
    ...extrasFromForm(flower(app), values, asNumber(computed[cfg.bouquetPriceFieldId], 0)),
  }
  const auth = authorizeAppV2Write(app, actor, {
    operation: 'update',
    row: { id: bouquetId, tableId: cfg.bouquetsTableId, values: current.data as Record<string, AppV2Json> },
    values: data,
  })
  if (!auth.ok) throw new RowWriteError('denied', auth.error)
  await updateRow(write, cfg.bouquetsTableId, bouquetId, data, actorKind(actor))
  return { id: bouquetId }
}
