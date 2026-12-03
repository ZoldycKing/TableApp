/** Shared bouquet tech-card math (client + server). */

export type FlowerBouquetLine = {
  itemId: string
  name?: string
  qty: number
}

export type FlowerBouquetStockItem = {
  id: string
  name: string
  /** Current nomenclature unit cost (₽). */
  cost: number
  /** On-hand stock qty. */
  stock: number
}

export type FlowerBouquetPricing = {
  cost: number
  markupPercent: number
  price: number
  margin: number
  manualPrice: boolean
  available: number
  shortfall: string | null
  compositionText: string
  clientCompositionText: string
}

const MONEY_EPS = 1e-9

/** Round money to kopecks. */
export function flowerBouquetMoney(value: number) {
  return Math.round((value + MONEY_EPS) * 100) / 100
}

/** Selling price rounded up to nearest 10 ₽. */
export function flowerBouquetRoundPrice(value: number) {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.ceil(value / 10 - MONEY_EPS) * 10
}

/** Russian plural helper for stem counts in composition text. */
export function flowerBouquetStemWord(n: number, one: string, few: string, many: string) {
  const abs = Math.abs(Math.trunc(n)) % 100
  const dig = abs % 10
  if (abs > 10 && abs < 20) return many
  if (dig === 1) return one
  if (dig >= 2 && dig <= 4) return few
  return many
}

function shortItemName(name: string) {
  return name
    .replace(/,\s*\d+\s*см\.?/iu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

type CompositionKind = 'flower' | 'greenery' | 'packaging' | 'other'

function compositionKind(name: string): CompositionKind {
  const lower = name.toLocaleLowerCase('ru-RU')
  if (/лент|крафт|бумаг|упаков/iu.test(lower)) return 'packaging'
  if (/эвкалипт|зелен|рускус|папоротник|аспидистр/iu.test(lower)) return 'greenery'
  if (/роз|тюльпан|хризантем|пион|гербер|лили|гвоздик|альстромер/iu.test(lower)) return 'flower'
  return 'other'
}

function compositionPart(line: FlowerBouquetLine): string | null {
  if (!line.itemId || !(line.qty > 0)) return null
  const raw = shortItemName(line.name?.trim() || 'позиция')
  const lower = raw.toLocaleLowerCase('ru-RU')
  if (/лент/iu.test(lower)) return `${line.qty} ${flowerBouquetStemWord(line.qty, 'лента', 'ленты', 'лент')}`
  if (/крафт|бумаг/iu.test(lower)) return line.qty === 1 ? 'крафт' : `${line.qty} крафт`
  if (/эвкалипт/iu.test(lower)) return `${line.qty} ${flowerBouquetStemWord(line.qty, 'эвкалипт', 'эвкалипта', 'эвкалиптов')}`
  // Species before colour: «Тюльпан розовый» must not match /роз/ inside «розовый».
  if (/тюльпан/iu.test(lower)) return `${line.qty} ${flowerBouquetStemWord(line.qty, 'тюльпан', 'тюльпана', 'тюльпанов')}`
  if (/хризантем/iu.test(lower)) {
    // Keep colour/variety so two chrys lines do not collapse to identical «N хризантемы».
    const detail = raw.replace(/^хризантема\s+/iu, '').trim()
    if (detail) return `${line.qty}× ${raw}`
    return `${line.qty} ${flowerBouquetStemWord(line.qty, 'хризантема', 'хризантемы', 'хризантем')}`
  }
  if (/роз/iu.test(lower)) return `${line.qty} ${flowerBouquetStemWord(line.qty, 'роза', 'розы', 'роз')}`
  return `${line.qty}× ${raw}`
}

/** Florist view: flowers, greenery, packaging — «7 роз, 3 эвкалипта, крафт». */
export function flowerBouquetCompositionText(lines: readonly FlowerBouquetLine[]) {
  return lines.map(compositionPart).filter(Boolean).join(', ')
}

/** Client view: flowers first, then greenery; packaging omitted. */
export function flowerBouquetClientCompositionText(lines: readonly FlowerBouquetLine[]) {
  const ranked = lines
    .map(line => ({ line, kind: compositionKind(shortItemName(line.name?.trim() || '')) }))
    .filter(entry => entry.kind !== 'packaging')
    .sort((a, b) => {
      const rank = (kind: CompositionKind) => kind === 'flower' ? 0 : kind === 'greenery' ? 1 : 2
      return rank(a.kind) - rank(b.kind)
    })
  return ranked.map(entry => compositionPart(entry.line)).filter(Boolean).join(', ')
}

/**
 * Cost uses nomenclature unit cost (item.Себестоимость) — denormalized current cost
 * on the stock card (typically last/avg purchase), not a live FIFO walk per stem.
 * Available = min floor(stock/qty) across lines; shortfall names the first missing item.
 */
export function flowerBouquetPricing(input: {
  lines: readonly FlowerBouquetLine[]
  stockById: ReadonlyMap<string, FlowerBouquetStockItem>
  markupPercent: number
  manualPrice?: boolean
  priceOverride?: number | null
}): FlowerBouquetPricing {
  let cost = 0
  let available = Number.POSITIVE_INFINITY
  let shortfall: string | null = null
  const named: FlowerBouquetLine[] = []

  for (const line of input.lines) {
    if (!line.itemId || !(line.qty > 0)) continue
    const stock = input.stockById.get(line.itemId)
    const name = stock?.name || line.name || 'Позиция'
    named.push({ itemId: line.itemId, name, qty: line.qty })
    const unit = stock && Number.isFinite(stock.cost) ? Math.max(0, stock.cost) : 0
    cost += unit * line.qty
    const onHand = stock && Number.isFinite(stock.stock) ? Math.max(0, stock.stock) : 0
    const can = Math.floor(onHand / line.qty)
    if (can < available) available = can
    if (can <= 0 && !shortfall) shortfall = name
  }

  if (!Number.isFinite(available) || available === Number.POSITIVE_INFINITY) available = 0
  cost = flowerBouquetMoney(cost)
  const markup = Number.isFinite(input.markupPercent) ? Math.max(0, input.markupPercent) : 0
  const manual = Boolean(input.manualPrice)
  const suggested = flowerBouquetRoundPrice(cost * (1 + markup / 100))
  const override = input.priceOverride
  const price = manual && override != null && Number.isFinite(override) && override >= 0
    ? flowerBouquetMoney(override)
    : suggested
  const margin = flowerBouquetMoney(price - cost)
  return {
    cost,
    markupPercent: markup,
    price,
    margin,
    manualPrice: manual,
    available: Math.max(0, available),
    shortfall: available > 0 ? null : shortfall,
    compositionText: flowerBouquetCompositionText(named),
    clientCompositionText: flowerBouquetClientCompositionText(named),
  }
}

export function parseFlowerBouquetLines(raw: unknown): FlowerBouquetLine[] {
  if (typeof raw !== 'string' || !raw.trim()) return []
  try {
    const parsed = JSON.parse(raw) as { lines?: { itemId?: string; name?: string; qty?: number }[] }
    return (parsed.lines ?? []).flatMap(line => {
      if (!line.itemId?.trim()) return []
      const qty = Math.round(Number(line.qty))
      if (!Number.isFinite(qty) || qty <= 0) return []
      return [{ itemId: line.itemId.trim(), name: line.name?.trim(), qty }]
    })
  } catch {
    return []
  }
}

export function serializeFlowerBouquetLines(lines: readonly FlowerBouquetLine[]) {
  return JSON.stringify({
    lines: lines
      .filter(line => line.itemId && line.qty > 0)
      .map(line => ({ itemId: line.itemId, qty: line.qty, ...(line.name ? { name: line.name } : {}) })),
  })
}
