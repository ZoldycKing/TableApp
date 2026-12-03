import { flowerMoney } from './flower-money'
import { FLOWER_TODAY_DAY } from './flower-today-shared'
import { flowerWriteoffAuthorLabel } from './flower-writeoff-shared'

export type FlowerReportPeriodKind = 'today' | '7d' | '30d' | 'custom'

export type FlowerReportRange = {
  from: string
  to: string
}

export type FlowerReportKpi = {
  key: 'revenue' | 'orders' | 'avg' | 'writeoffs' | 'margin'
  label: string
  value: number
  valueLabel: string
  delta: number
  deltaLabel: string
  deltaTone: 'up' | 'down' | 'flat' | 'empty'
  deltaCaption: string
  hint?: string
}

export type FlowerReportDayBar = {
  day: string
  label: string
  revenue: number
}

/** Shop-floor hours shown on a 1-day revenue chart. */
export const FLOWER_REPORT_HOUR_START = 8
export const FLOWER_REPORT_HOUR_END = 22

export type FlowerReportBouquetRow = {
  name: string
  qty: number
  revenue: number
  revenueLabel: string
  margin: number
  marginLabel: string
}

export type FlowerReportWriteoffRow = {
  reason: string
  amount: number
  amountLabel: string
  share: number
  shareLabel: string
}

export type FlowerReportChannelRow = {
  channel: string
  revenue: number
  revenueLabel: string
  shareLabel: string
  count: number
}

export type FlowerReportFloristRow = {
  name: string
  qty: number
}

export type FlowerReportPayload = {
  range: FlowerReportRange
  previous: FlowerReportRange
  empty: boolean
  kpis: FlowerReportKpi[]
  days: FlowerReportDayBar[]
  bouquets: FlowerReportBouquetRow[]
  writeoffs: FlowerReportWriteoffRow[]
  channels: FlowerReportChannelRow[]
  florists: FlowerReportFloristRow[]
  csv: string
}

export const FLOWER_REPORT_CHANNELS = ['Зал', 'Витрина', 'Доставка', 'Самовывоз'] as const
export const FLOWER_REPORT_WRITEOFF_REASONS = ['Увядание', 'Брак', 'Сборка'] as const

const MS_DAY = 86_400_000

export function flowerReportAnchorDay(now = FLOWER_TODAY_DAY) {
  return /^\d{4}-\d{2}-\d{2}$/.test(now) ? now : FLOWER_TODAY_DAY
}

export function addCalendarDays(isoDay: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDay)
  if (!match) return isoDay
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  date.setUTCDate(date.getUTCDate() + delta)
  const yyyy = date.getUTCFullYear()
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${yyyy}-${mm}-${dd}`
}

export function daysInclusive(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0
  return Math.floor((b - a) / MS_DAY) + 1
}

export function previousRange(range: FlowerReportRange): FlowerReportRange {
  const span = daysInclusive(range.from, range.to)
  if (span <= 0) return { from: range.from, to: range.to }
  const to = addCalendarDays(range.from, -1)
  const from = addCalendarDays(to, -(span - 1))
  return { from, to }
}

export function rangeForPeriod(kind: FlowerReportPeriodKind, custom?: FlowerReportRange, anchor = flowerReportAnchorDay()): FlowerReportRange {
  if (kind === 'today') return { from: anchor, to: anchor }
  if (kind === '7d') return { from: addCalendarDays(anchor, -6), to: anchor }
  if (kind === '30d') return { from: addCalendarDays(anchor, -29), to: anchor }
  const from = custom?.from && custom.from <= (custom.to || custom.from) ? custom.from : anchor
  const to = custom?.to && custom.to >= from ? custom.to : from
  return { from, to }
}

export function dayInRange(day: string, range: FlowerReportRange) {
  return Boolean(day) && day >= range.from && day <= range.to
}

export function formatReportDayLabel(iso: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return iso
  return `${match[3]}.${match[2]}`
}

const FLOWER_REPORT_ZONE = 'Europe/Moscow'

function moscowDateParts(ms: number) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: FLOWER_REPORT_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const read = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value ?? ''
  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    hour: Number(read('hour')),
    minute: Number(read('minute')),
  }
}

/** Calendar day for flower date fields (plain YYYY-MM-DD or zoned ISO → Europe/Moscow day). */
export function flowerReportCalendarDay(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
  if (!raw) return ''
  const plain = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (plain) return plain[0]
  const dmy = raw.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:[ T]\d{2}:\d{2})?/)
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (iso) {
    const zoned = /Z$/i.test(raw) || /[+-]\d{2}:?\d{2}$/.test(raw)
    if (zoned) {
      const ms = Date.parse(raw)
      if (Number.isFinite(ms)) {
        const wall = moscowDateParts(ms)
        if (wall.year && wall.month && wall.day) return `${wall.year}-${wall.month}-${wall.day}`
      }
    }
    // Naive local datetime: keep the embedded calendar day.
    return `${iso[1]}-${iso[2]}-${iso[3]}`
  }
  return ''
}

/** Hour of day (0–23) from a date/time field, or null when only a calendar day is known. */
export function flowerReportHour(value: unknown): number | null {
  const raw = typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim()
  if (!raw) return null
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/)
  if (iso) {
    const zoned = /Z$/i.test(raw) || /[+-]\d{2}:?\d{2}$/.test(raw)
    if (zoned) {
      const ms = Date.parse(raw)
      if (!Number.isFinite(ms)) return null
      const wall = moscowDateParts(ms)
      // Date-only fields persist as Moscow midnight (e.g. 21:00Z) — not a real sale hour.
      if (wall.hour === 0 && wall.minute === 0) return null
      return Number.isFinite(wall.hour) && wall.hour >= 0 && wall.hour <= 23 ? wall.hour : null
    }
    const hour = Number(iso[4])
    return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : null
  }
  const spaced = raw.match(/[ T](\d{2}):\d{2}/)
  if (spaced) {
    const hour = Number(spaced[1])
    return Number.isFinite(hour) && hour >= 0 && hour <= 23 ? hour : null
  }
  return null
}

export function formatReportRangeLabel(range: FlowerReportRange) {
  const one = (iso: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
    if (!match) return iso
    return `${match[3]}.${match[2]}.${match[1]}`
  }
  if (range.from === range.to) return one(range.from)
  return `${one(range.from)} – ${one(range.to)}`
}

export function mapWriteoffReasonForReport(raw: string): (typeof FLOWER_REPORT_WRITEOFF_REASONS)[number] | null {
  const text = raw.trim()
  if (!text) return null
  if (text === 'Увял' || text === 'Увядание') return 'Увядание'
  if (text === 'Брак') return 'Брак'
  if (text === 'Сборка' || text === 'Витрина' || text === 'Прочее') return 'Сборка'
  return null
}

export function classifySaleChannel(name: string): 'Зал' | 'Витрина' {
  return /витрин/i.test(name) ? 'Витрина' : 'Зал'
}

function percentDelta(current: number, previous: number) {
  if (!(previous > 0) || !Number.isFinite(previous)) {
    return { delta: 0, deltaLabel: '—', deltaTone: 'empty' as const }
  }
  const delta = ((current - previous) / previous) * 100
  if (!Number.isFinite(delta) || Math.abs(delta) < 0.05) {
    return { delta: 0, deltaLabel: '→ 0%', deltaTone: 'flat' as const }
  }
  const rounded = Math.round(delta * 10) / 10
  const arrow = rounded > 0 ? '↑' : '↓'
  const label = `${arrow} ${rounded > 0 ? '+' : ''}${rounded.toFixed(1).replace(/\.0$/, '')}%`
  return {
    delta: rounded,
    deltaLabel: label,
    deltaTone: (rounded > 0 ? 'up' : 'down') as 'up' | 'down',
  }
}

export function flowerReportDeltaCaption(range: FlowerReportRange) {
  const span = daysInclusive(range.from, range.to)
  if (span <= 1) return 'к вчера'
  if (span === 7) return 'к прошлым 7 дням'
  if (span === 30) return 'к прошлым 30 дням'
  return 'к прошлому периоду'
}

export function formatCompactRubles(value: number) {
  const n = Math.max(0, Math.round(value))
  if (n >= 1000) {
    const thousands = n / 1000
    const text = thousands >= 10 ? String(Math.round(thousands)) : thousands.toFixed(1).replace(/\.0$/, '')
    return `${text} тыс.`
  }
  return `${n}`
}

export type FlowerReportSaleInput = {
  name: string
  date: string
  /** Local hour 0–23 when known; used for 1-day hourly charts. */
  hour?: number | null
  price: number
  cost: number
  margin: number
  seller: string
}

export type FlowerReportOrderInput = {
  date: string
  /** Local hour 0–23 when known; used for 1-day hourly charts. */
  hour?: number | null
  total: number
  cost: number
  status: string
  fulfillment: 'delivery' | 'pickup' | 'other'
  paid: boolean
  cart: { name: string; qty: number; price: number; cost: number }[]
  florist: string
}

export type FlowerReportWriteoffInput = {
  date: string
  reason: string
  cost: number
  author: string
}

export function buildFlowerReportPayload(input: {
  range: FlowerReportRange
  sales: readonly FlowerReportSaleInput[]
  orders: readonly FlowerReportOrderInput[]
  writeoffs: readonly FlowerReportWriteoffInput[]
}): FlowerReportPayload {
  const previous = previousRange(input.range)
  const current = summarizeWindow(input.range, input)
  const prior = summarizeWindow(previous, input)
  const empty = current.revenue <= 0 && current.orderEvents <= 0 && current.writeoffSum <= 0

  const writeoffPct = current.cogs > 0 ? (current.writeoffSum / current.cogs) * 100 : 0
  const avg = current.orderEvents > 0 ? current.revenue / current.orderEvents : 0
  const priorAvg = prior.orderEvents > 0 ? prior.revenue / prior.orderEvents : 0
  const priorEmpty = prior.revenue <= 0 && prior.orderEvents <= 0 && prior.writeoffSum <= 0
  const caption = flowerReportDeltaCaption(input.range)
  const withCaption = (meta: ReturnType<typeof percentDelta>, invertTone = false): Pick<FlowerReportKpi, 'delta' | 'deltaLabel' | 'deltaTone' | 'deltaCaption'> => {
    if (priorEmpty) return { delta: 0, deltaLabel: '—', deltaTone: 'empty', deltaCaption: caption }
    const tone = invertTone
      ? meta.deltaTone === 'up' ? 'down' as const : meta.deltaTone === 'down' ? 'up' as const : meta.deltaTone
      : meta.deltaTone
    return { ...meta, deltaTone: tone, deltaCaption: caption }
  }

  const kpis: FlowerReportKpi[] = [
    {
      key: 'revenue',
      label: 'Выручка',
      value: current.revenue,
      valueLabel: flowerMoney(current.revenue),
      ...withCaption(percentDelta(current.revenue, prior.revenue)),
    },
    {
      key: 'orders',
      label: 'Чеки',
      value: current.orderEvents,
      valueLabel: String(current.orderEvents),
      ...withCaption(percentDelta(current.orderEvents, prior.orderEvents)),
    },
    {
      key: 'avg',
      label: 'Средний чек',
      value: avg,
      valueLabel: flowerMoney(avg),
      ...withCaption(percentDelta(avg, priorAvg)),
    },
    {
      key: 'writeoffs',
      label: 'Списания',
      value: current.writeoffSum,
      valueLabel: flowerMoney(current.writeoffSum),
      hint: current.cogs > 0 ? `${writeoffPct.toFixed(1).replace(/\.0$/, '')}% от себестоимости` : undefined,
      // Rising write-offs stay red (bad); falling stay green.
      ...withCaption(percentDelta(current.writeoffSum, prior.writeoffSum), true),
    },
    {
      key: 'margin',
      label: 'Валовая маржа',
      value: current.margin,
      valueLabel: flowerMoney(current.margin),
      ...withCaption(percentDelta(current.margin, prior.margin)),
    },
  ]

  const singleDay = input.range.from === input.range.to
  const days: FlowerReportDayBar[] = []
  if (singleDay) {
    for (let hour = FLOWER_REPORT_HOUR_START; hour <= FLOWER_REPORT_HOUR_END; hour += 1) {
      days.push({
        day: `${input.range.from}T${String(hour).padStart(2, '0')}`,
        label: String(hour).padStart(2, '0'),
        revenue: current.byHour.get(hour) ?? 0,
      })
    }
  } else {
    for (let cursor = input.range.from; cursor <= input.range.to; cursor = addCalendarDays(cursor, 1)) {
      days.push({
        day: cursor,
        label: formatReportDayLabel(cursor),
        revenue: current.byDay.get(cursor) ?? 0,
      })
    }
  }

  const bouquets = [...current.bouquets.values()]
    .sort((a, b) => b.revenue - a.revenue || a.name.localeCompare(b.name, 'ru'))
    .slice(0, 8)
    .map(row => ({
      ...row,
      revenueLabel: flowerMoney(row.revenue),
      marginLabel: flowerMoney(row.margin),
    }))

  const writeoffTotal = FLOWER_REPORT_WRITEOFF_REASONS.reduce((sum, reason) => sum + (current.writeoffByReason.get(reason) ?? 0), 0)
  const writeoffs = FLOWER_REPORT_WRITEOFF_REASONS.map(reason => {
    const amount = current.writeoffByReason.get(reason) ?? 0
    const share = writeoffTotal > 0 ? Math.round((amount / writeoffTotal) * 100) : 0
    return {
      reason,
      amount,
      amountLabel: flowerMoney(amount),
      share,
      shareLabel: `${share}%`,
    }
  })

  const channelTotal = FLOWER_REPORT_CHANNELS.reduce((sum, channel) => sum + (current.channelRevenue.get(channel) ?? 0), 0)
  const channels = FLOWER_REPORT_CHANNELS.map(channel => {
    const revenue = current.channelRevenue.get(channel) ?? 0
    const share = channelTotal > 0 ? Math.round((revenue / channelTotal) * 100) : 0
    return {
      channel,
      revenue,
      revenueLabel: flowerMoney(revenue),
      shareLabel: `${share}%`,
      count: current.channelCount.get(channel) ?? 0,
    }
  })

  const florists = [...current.florists.entries()]
    .map(([name, qty]) => ({ name: flowerWriteoffAuthorLabel(name), qty }))
    .filter(row => row.qty > 0)
    .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, 'ru'))

  const csv = buildCsv({ range: input.range, kpis, bouquets, writeoffs, channels, florists, days })

  return {
    range: input.range,
    previous,
    empty,
    kpis,
    days,
    bouquets,
    writeoffs,
    channels,
    florists,
    csv,
  }
}

function summarizeWindow(
  range: FlowerReportRange,
  input: {
    sales: readonly FlowerReportSaleInput[]
    orders: readonly FlowerReportOrderInput[]
    writeoffs: readonly FlowerReportWriteoffInput[]
  },
) {
  let revenue = 0
  let cogs = 0
  let orderEvents = 0
  let writeoffSum = 0
  const byDay = new Map<string, number>()
  const byHour = new Map<number, number>()
  const bouquets = new Map<string, { name: string; qty: number; revenue: number; margin: number }>()
  const writeoffByReason = new Map<string, number>()
  const channelRevenue = new Map<string, number>()
  const channelCount = new Map<string, number>()
  const florists = new Map<string, number>()

  const bumpChannel = (channel: string, amount: number) => {
    channelRevenue.set(channel, (channelRevenue.get(channel) ?? 0) + amount)
    channelCount.set(channel, (channelCount.get(channel) ?? 0) + 1)
  }
  const bumpBouquet = (name: string, qty: number, price: number, cost: number) => {
    const key = name.trim() || 'Букет'
    const prev = bouquets.get(key) ?? { name: key, qty: 0, revenue: 0, margin: 0 }
    prev.qty += qty
    prev.revenue += price
    prev.margin += price - cost
    bouquets.set(key, prev)
  }
  const bumpDay = (day: string, amount: number) => {
    byDay.set(day, (byDay.get(day) ?? 0) + amount)
  }
  const clampHour = (hour: number | null | undefined) => {
    if (typeof hour === 'number' && Number.isFinite(hour) && hour >= 0 && hour <= 23) return Math.trunc(hour)
    return 12
  }
  const bumpHour = (hour: number | null | undefined, amount: number) => {
    const key = clampHour(hour)
    byHour.set(key, (byHour.get(key) ?? 0) + amount)
  }
  const bumpFlorist = (name: string, qty: number) => {
    const label = name.trim() || '—'
    if (label === '—') return
    florists.set(label, (florists.get(label) ?? 0) + qty)
  }

  for (const sale of input.sales) {
    if (!dayInRange(sale.date, range)) continue
    revenue += sale.price
    cogs += sale.cost
    orderEvents += 1
    bumpDay(sale.date, sale.price)
    bumpHour(sale.hour, sale.price)
    bumpBouquet(sale.name, 1, sale.price, sale.cost)
    bumpChannel(classifySaleChannel(sale.name), sale.price)
    bumpFlorist(sale.seller, 1)
  }

  for (const order of input.orders) {
    if (!dayInRange(order.date, range)) continue
    if (order.status === 'cancelled') continue
    const countable = order.paid || order.status === 'done' || order.status === 'delivery' || order.status === 'ready' || order.status === 'collecting' || order.status === 'new'
    if (!countable) continue
    // Revenue: paid / completed only (matches Сегодня).
    const countsRevenue = order.paid || order.status === 'done'
    if (countsRevenue) {
      revenue += order.total
      cogs += order.cost
      bumpDay(order.date, order.total)
      bumpHour(order.hour, order.total)
      const channel = order.fulfillment === 'delivery' ? 'Доставка' : order.fulfillment === 'pickup' ? 'Самовывоз' : 'Витрина'
      bumpChannel(channel, order.total)
    }
    orderEvents += 1
    for (const line of order.cart) {
      bumpBouquet(line.name, line.qty, line.price * line.qty, line.cost * line.qty)
    }
    const assembled = order.status === 'collecting' || order.status === 'ready' || order.status === 'delivery' || order.status === 'done'
    if (assembled) {
      const qty = order.cart.reduce((sum, line) => sum + line.qty, 0) || 1
      bumpFlorist(order.florist, qty)
    }
  }

  for (const row of input.writeoffs) {
    if (!dayInRange(row.date, range)) continue
    const reason = mapWriteoffReasonForReport(row.reason)
    if (!reason) continue
    writeoffSum += row.cost
    writeoffByReason.set(reason, (writeoffByReason.get(reason) ?? 0) + row.cost)
  }

  return {
    revenue,
    cogs,
    margin: revenue - cogs,
    orderEvents,
    writeoffSum,
    byDay,
    byHour,
    bouquets,
    writeoffByReason,
    channelRevenue,
    channelCount,
    florists,
  }
}

function buildCsv(input: {
  range: FlowerReportRange
  kpis: FlowerReportKpi[]
  bouquets: FlowerReportBouquetRow[]
  writeoffs: FlowerReportWriteoffRow[]
  channels: FlowerReportChannelRow[]
  florists: FlowerReportFloristRow[]
  days: FlowerReportDayBar[]
}) {
  const lines: string[] = []
  const cell = (value: string | number) => {
    const text = String(value)
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  lines.push(['Период', formatReportRangeLabel(input.range)].map(cell).join(';'))
  lines.push('')
  lines.push(['Показатель', 'Значение', 'Δ'].map(cell).join(';'))
  for (const kpi of input.kpis) {
    lines.push([kpi.label, kpi.valueLabel, kpi.deltaLabel].map(cell).join(';'))
  }
  lines.push('')
  const singleDay = input.range.from === input.range.to
  lines.push([singleDay ? 'Час' : 'День', 'Выручка'].map(cell).join(';'))
  for (const day of input.days) {
    lines.push([day.label, Math.round(day.revenue)].map(cell).join(';'))
  }
  lines.push('')
  lines.push(['Топ букетов', 'Кол-во', 'Выручка', 'Маржа'].map(cell).join(';'))
  for (const row of input.bouquets) {
    lines.push([row.name, row.qty, Math.round(row.revenue), Math.round(row.margin)].map(cell).join(';'))
  }
  lines.push('')
  lines.push(['Списания', 'Сумма', 'Доля'].map(cell).join(';'))
  for (const row of input.writeoffs) {
    lines.push([row.reason, Math.round(row.amount), row.shareLabel].map(cell).join(';'))
  }
  lines.push('')
  lines.push(['Канал', 'Выручка', 'Доля', 'Чеков'].map(cell).join(';'))
  for (const row of input.channels) {
    lines.push([row.channel, Math.round(row.revenue), row.shareLabel, row.count].map(cell).join(';'))
  }
  lines.push('')
  lines.push(['Флорист', 'Букетов'].map(cell).join(';'))
  for (const row of input.florists) {
    lines.push([row.name, row.qty].map(cell).join(';'))
  }
  return `${lines.join('\n')}\n`
}
