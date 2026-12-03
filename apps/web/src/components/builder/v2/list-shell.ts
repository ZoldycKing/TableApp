import type { AppV2, AppV2Record } from '@tableapp/schema/app-v2'
import { APP_TIME_ZONE, calendarDay } from '@tableapp/schema'
import type { BuilderV2DataPage, BuilderV2DataRecord } from '@/lib/builder-v2-data-types'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { purchaseMoney } from '@/lib/purchase-format'
import type { ShellMetric, ShellTab } from './layout-shell'
import type { ListFilterDef } from './list-filters'

export type ListShellKind =
  | 'inventory-items'
  | 'inventory-movements'
  | 'inventory-purchases'
  | 'inventory-suppliers'
  | 'inventory-counts'
  | 'flower-items'
  | 'flower-receipt'
  | 'flower-writeoffs'
  | 'flower-bouquets'
  | 'flower-kassa'
  | 'flower-sales'
  | 'flower-orders'
  | 'crm-board'
  | 'crm-clients'
  | 'shop-orders'

const INVENTORY_KINDS = new Set<ListShellKind>([
  'inventory-items',
  'inventory-movements',
  'inventory-purchases',
  'inventory-suppliers',
  'inventory-counts',
])

function flowerTypeChipLabel(name: string): string {
  return name === 'Цветок' ? 'Цветы' : name
}

/** Rows marked «Списать» (red freshness), packaging excluded. */
export function flowerSpoilCount(rows: readonly AppV2Record[], flower: NonNullable<AppV2['flower']>): number {
  let count = 0
  for (const row of rows) {
    const type = String(row.values[flower.itemTypeFieldId] ?? '')
    if (type === flower.typePack) continue
    if (String(row.values[flower.itemFreshnessFieldId] ?? '') === flower.freshnessSpoil) count += 1
  }
  return count
}

/** Same rule as the spoil KPI: packaging excluded, only «Списать» freshness. */
function flowerAttentionCount(rows: readonly AppV2Record[], flower: NonNullable<AppV2['flower']>): number {
  return flowerSpoilCount(rows, flower)
}

function flowerMovementDay(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number' && !(raw instanceof Date)) return null
  if (typeof raw === 'number') return calendarDay(new Date(raw), APP_TIME_ZONE)
  return calendarDay(raw, APP_TIME_ZONE)
}

function flowerPeriodCutoff(period: string): string | null {
  if (!period || period === 'all') return null
  const today = calendarDay(new Date(), APP_TIME_ZONE)
  if (!today) return null
  if (period === '7d' || period === '30d') {
    const days = period === '7d' ? 7 : 30
    const from = new Date()
    // Civil day in Moscow: step back from «today» midnight in that zone.
    const todayInstant = Date.parse(`${today}T12:00:00+03:00`)
    const fromDay = new Date(Number.isFinite(todayInstant) ? todayInstant : Date.now())
    fromDay.setUTCDate(fromDay.getUTCDate() - (days - 1))
    return calendarDay(fromDay, APP_TIME_ZONE)
  }
  if (period === 'month') return `${today.slice(0, 7)}-01`
  if (period === 'today') return today
  return null
}

/** Maps a published list screen to the shared layout skeleton kind. */
export function listShellScreen(app: AppV2, screenId: string): ListShellKind | null {
  const inv = app.inventory
  if (inv) {
    if (screenId === inv.itemsScreenId) return 'inventory-items'
    if (screenId === inv.movementsScreenId) return 'inventory-movements'
    if (screenId === inv.purchasesScreenId) return 'inventory-purchases'
    if (screenId === inv.suppliersScreenId) return 'inventory-suppliers'
    if (screenId === inv.countsScreenId) return 'inventory-counts'
  }
  const flower = app.flower
  if (flower && screenId === flower.skladScreenId) return 'flower-items'
  if (flower && screenId === flower.priemkaScreenId) return 'flower-receipt'
  if (flower && screenId === flower.writeOffsScreenId) return 'flower-writeoffs'
  if (flower && flower.bouquetsScreenId && screenId === flower.bouquetsScreenId) return 'flower-bouquets'
  if (flower && flower.kassaScreenId && screenId === flower.kassaScreenId) return 'flower-kassa'
  if (flower && flower.salesScreenId && screenId === flower.salesScreenId) return 'flower-sales'
  if (flower && flower.ordersScreenId && screenId === flower.ordersScreenId) return 'flower-orders'
  const crm = app.crm
  if (crm) {
    if (screenId === crm.boardScreenId) return 'crm-board'
    if (screenId === crm.clientsScreenId) return 'crm-clients'
  }
  const shop = app.shop
  if (shop?.ordersScreenId && screenId === shop.ordersScreenId) return 'shop-orders'
  return null
}

export function listShellTitle(kind: ListShellKind): string {
  switch (kind) {
    case 'inventory-items': return 'Товары'
    case 'inventory-movements': return 'История склада'
    case 'inventory-purchases': return 'Закупки'
    case 'inventory-suppliers': return 'Поставщики'
    case 'inventory-counts': return 'Инвентаризация'
    case 'flower-items': return 'Склад цветка'
    case 'flower-receipt': return 'Приёмка'
    case 'flower-writeoffs': return 'Списания'
    case 'flower-bouquets': return 'Букеты'
    case 'flower-kassa': return 'Продажа в зале'
    case 'flower-sales': return 'Продажи'
    case 'flower-orders': return 'Заказы'
    case 'crm-board': return 'Сделки'
    case 'crm-clients': return 'Клиенты'
    case 'shop-orders': return 'Заказы'
  }
}

export function formatShellCount(value: number, one: string, few: string, many: string): string {
  const n = Math.abs(Math.trunc(value))
  const mod10 = n % 10
  const mod100 = n % 100
  const word = mod100 >= 11 && mod100 <= 14 ? many : mod10 === 1 ? one : mod10 >= 2 && mod10 <= 4 ? few : many
  return `${n.toLocaleString('ru-RU')} ${word}`
}

export function formatShellMoney(value: number): string {
  return purchaseMoney(value)
}

function metricVisible(value: ShellMetric['value']): boolean {
  return value != null && value !== '' && value !== '—'
}

type ShellMetricsInput = {
  kind: ListShellKind
  page?: BuilderV2DataPage
  rows?: readonly AppV2Record[]
  inventory?: NonNullable<AppV2['inventory']>
  flower?: NonNullable<AppV2['flower']>
  crm?: NonNullable<AppV2['crm']>
  shop?: NonNullable<AppV2['shop']>
  table?: BuilderV2Table
  lowStockCount?: number | null
  supplierPurchasedTotal?: number
  supplierOrdersTotal?: number
  openPurchaseTotal?: number | null
  clientOpenDeals?: number
  clientPipelineAmount?: number
  clientDueToday?: number
  clientDueOverdue?: number
}

function rowsOf(input: ShellMetricsInput): readonly AppV2Record[] {
  return input.rows ?? input.page?.rows ?? []
}

export function buildListShellMetrics(input: ShellMetricsInput): ShellMetric[] {
  const { kind, page, inventory, flower, crm, shop, table, lowStockCount, openPurchaseTotal, clientOpenDeals, clientPipelineAmount } = input
  const rows = rowsOf(input)
  const total = page?.total ?? rows.length

  if (kind === 'inventory-items' && inventory) {
    let stockValue = 0
    let low = 0
    for (const row of rows) {
      if (row.values[inventory.itemLowFieldId] === true) low += 1
      const stock = Number(row.values[inventory.itemStockFieldId])
      const cost = Number(row.values[inventory.itemCostFieldId])
      if (Number.isFinite(stock) && Number.isFinite(cost)) stockValue += stock * cost
    }
    const below = lowStockCount != null ? lowStockCount : low
    const metrics: ShellMetric[] = []
    if (stockValue > 0) {
      metrics.push({ key: 'value', value: formatShellMoney(stockValue), caption: 'Стоимость остатка' })
    }
    metrics.push({
      key: 'low',
      value: String(below),
      caption: 'Ниже минимума',
      ...(below > 0 ? { pill: 'Заказать ›', tone: 'rose' as const } : {}),
    })
    metrics.push({
      key: 'open_po',
      value: formatShellMoney(openPurchaseTotal != null && openPurchaseTotal > 0 ? openPurchaseTotal : 0),
      caption: 'В заказах поставщикам',
    })
    return metrics
  }

  if (kind === 'inventory-movements' && inventory) {
    const byType = new Map<string, number>()
    for (const row of rows) {
      const typeRaw = row.values[inventory.movementTypeFieldId]
      const key = typeof typeRaw === 'string' ? typeRaw : String(typeRaw ?? 'other')
      byType.set(key, (byType.get(key) ?? 0) + 1)
    }
    const typeField = table?.fields.find(field => field.id === inventory.movementTypeFieldId)
    const labels = new Map(typeField?.choices?.map(choice => [choice.id, choice.name]) ?? [])
    const top = [...byType.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2)
    const metrics: ShellMetric[] = [
      { key: 'ops', value: formatShellCount(total, 'операция', 'операции', 'операций'), caption: 'Всего' },
    ]
    for (const [id, count] of top) {
      metrics.push({ key: id, value: String(count), caption: labels.get(id) ?? 'Операции' })
    }
    return metrics.filter(metric => metricVisible(metric.value))
  }

  if (kind === 'flower-writeoffs' && flower) {
    let losses = 0
    let monthLosses = 0
    const monthStart = flowerPeriodCutoff('month')
    const today = flowerPeriodCutoff('today')
    const byReason = new Map<string, number>()
    for (const row of rows) {
      const cost = Number(row.values[flower.movementCostFieldId])
      const amount = Number.isFinite(cost) && cost > 0 ? cost : 0
      losses += amount
      const day = flowerMovementDay(row.values[flower.movementDateFieldId])
      if (amount && monthStart && today && day && day >= monthStart && day <= today) monthLosses += amount
      const reason = String(row.values[flower.movementReasonFieldId] ?? '')
      if (reason) byReason.set(reason, (byReason.get(reason) ?? 0) + 1)
    }
    const reasonField = table?.fields.find(field => field.id === flower.movementReasonFieldId)
    const reasonLabels = new Map(reasonField?.choices?.map(choice => [choice.id, choice.name]) ?? [])
    const top = [...byReason.entries()].sort((a, b) => b[1] - a[1])[0]
    const topLabel = top ? (reasonLabels.get(top[0]) ?? top[0]) : '—'
    return [
      { key: 'month_losses', value: formatShellMoney(monthLosses || losses), caption: 'За месяц' },
      { key: 'top_reason', value: topLabel, caption: 'Топ причина' },
    ]
  }

  if (kind === 'flower-bouquets' && flower?.bouquetMarginFieldId) {
    const marginId = flower.bouquetMarginFieldId
    let marginSum = 0
    let marginCount = 0
    for (const row of rows) {
      const margin = Number(row.values[marginId])
      if (Number.isFinite(margin)) {
        marginSum += margin
        marginCount += 1
      }
    }
    const avg = marginCount ? marginSum / marginCount : 0
    return [
      { key: 'count', value: formatShellCount(total, 'букет', 'букета', 'букетов'), caption: 'В каталоге' },
      { key: 'avg_margin', value: formatShellMoney(avg), caption: 'Средняя маржа' },
    ]
  }

  if (kind === 'flower-sales' && flower?.salePriceFieldId && flower.saleMarginFieldId && flower.saleDateFieldId) {
    const today = flowerPeriodCutoff('today')
    let dayRevenue = 0
    let dayCount = 0
    let dayMargin = 0
    for (const row of rows) {
      const price = Number(row.values[flower.salePriceFieldId])
      const margin = Number(row.values[flower.saleMarginFieldId])
      const day = flowerMovementDay(row.values[flower.saleDateFieldId])
      if (today && day === today) {
        if (Number.isFinite(price)) {
          dayRevenue += price
          dayCount += 1
        }
        if (Number.isFinite(margin)) dayMargin += margin
      }
    }
    const avgCheck = dayCount ? dayRevenue / dayCount : 0
    return [
      { key: 'day_revenue', value: formatShellMoney(dayRevenue), caption: 'Выручка за день' },
      { key: 'avg_check', value: formatShellMoney(avgCheck), caption: 'Средний чек' },
      { key: 'day_margin', value: formatShellMoney(dayMargin), caption: 'Маржа за день' },
    ]
  }

  if (kind === 'flower-items' && flower) {
    const spoil = flowerSpoilCount(rows, flower)
    let stockValue = 0
    for (const row of rows) {
      const stock = Number(row.values[flower.itemStockFieldId])
      const cost = Number(row.values[flower.itemCostFieldId])
      if (Number.isFinite(stock) && Number.isFinite(cost)) stockValue += stock * cost
    }
    const metrics: ShellMetric[] = []
    if (stockValue > 0) {
      metrics.push({ key: 'value', value: formatShellMoney(stockValue), caption: 'Стоимость остатка' })
    }
    metrics.push({
      key: 'spoil',
      value: formatShellCount(spoil, 'позицию пора списать', 'позиции пора списать', 'позиций пора списать'),
      caption: 'Пора списать',
      ...(spoil > 0 ? { pill: 'Открыть ›', tone: 'rose' as const } : {}),
    })
    return metrics
  }

  if (kind === 'inventory-purchases' && inventory) {
    const statuses = new Map<string, number>()
    let orderedAmount = 0
    let receivedThisMonth = 0
    const monthAgo = Date.now() - 30 * 86_400_000
    for (const row of rows) {
      const status = inventory.purchaseStatusFieldId ? String(row.values[inventory.purchaseStatusFieldId] ?? '') : ''
      if (status) statuses.set(status, (statuses.get(status) ?? 0) + 1)
      const totalRaw = inventory.purchaseTotalFieldId ? row.values[inventory.purchaseTotalFieldId] : null
      const totalValue = typeof totalRaw === 'number' && Number.isFinite(totalRaw) ? totalRaw : 0
      if (inventory.statusOrdered && status === inventory.statusOrdered) orderedAmount += totalValue
      if (inventory.statusReceived && status === inventory.statusReceived) {
        const dateRaw = inventory.purchaseDateFieldId ? row.values[inventory.purchaseDateFieldId] : null
        const ms = typeof dateRaw === 'string' || typeof dateRaw === 'number' ? Date.parse(String(dateRaw)) : NaN
        if (Number.isFinite(ms) && ms >= monthAgo) receivedThisMonth += 1
      }
    }
    const draftCount = inventory.statusDraft ? (statuses.get(inventory.statusDraft) ?? 0) : 0
    return [
      { key: 'awaiting', value: formatShellMoney(orderedAmount), caption: 'Ожидается поставок' },
      { key: 'drafts', value: String(draftCount), caption: 'Черновики' },
      { key: 'received_month', value: String(receivedThisMonth), caption: 'Получено за месяц' },
    ]
  }

  if (kind === 'inventory-suppliers') {
    const orders = input.supplierOrdersTotal ?? 0
    const purchased = input.supplierPurchasedTotal ?? 0
    return [
      { key: 'suppliers', value: formatShellCount(total, 'поставщик', 'поставщика', 'поставщиков'), caption: 'В базе' },
      { key: 'orders', value: String(orders), caption: 'Заказов всего' },
      ...(purchased > 0 ? [{ key: 'sum', value: formatShellMoney(purchased), caption: 'Закуплено' }] : []),
    ]
  }

  if (kind === 'inventory-counts' && inventory) {
    let draft = 0
    let posted = 0
    for (const row of rows) {
      const status = inventory.countStatusFieldId ? String(row.values[inventory.countStatusFieldId] ?? '') : ''
      if (inventory.countStatusDraft && status === inventory.countStatusDraft) draft += 1
      else if (inventory.countStatusPosted && status === inventory.countStatusPosted) posted += 1
    }
    return [
      { key: 'total', value: formatShellCount(total, 'документ', 'документа', 'документов'), caption: 'Инвентаризаций' },
      { key: 'draft', value: String(draft), caption: 'Черновики' },
      { key: 'posted', value: String(posted), caption: 'Проведено' },
    ]
  }

  if (kind === 'crm-board') {
    const columns = page?.board?.columns
    if (columns?.length) {
      const open = columns.reduce((sum, col) => sum + col.total, 0)
      const won = columns.find(col => /выигр|успех|закрыт/i.test(col.name))?.total ?? 0
      let pipeline = 0
      for (const row of rows) {
        const sum = crm ? Number(row.values[crm.sumFieldId]) : NaN
        if (Number.isFinite(sum)) pipeline += sum
      }
      return [
        { key: 'deals', value: formatShellCount(open, 'сделка', 'сделки', 'сделок'), caption: 'На воронке' },
        ...(pipeline > 0 ? [{ key: 'pipe', value: formatShellMoney(pipeline), caption: 'Сумма в воронке' }] : []),
        { key: 'won', value: String(won), caption: 'Выиграно' },
      ]
    }
    return [{ key: 'deals', value: formatShellCount(total, 'сделка', 'сделки', 'сделок'), caption: 'Сделок' }]
  }

  if (kind === 'crm-clients') {
    const dueToday = input.clientDueToday ?? 0
    const dueOverdue = input.clientDueOverdue ?? 0
    const dueLabel = dueOverdue > 0
      ? `${dueOverdue} просрочено`
      : dueToday > 0
        ? `${dueToday} сегодня`
        : 'нет'
    return [
      ...(clientPipelineAmount != null && clientPipelineAmount > 0 ? [{ key: 'pipe', value: formatShellMoney(clientPipelineAmount), caption: 'Сумма сделок' }] : []),
      ...(clientOpenDeals != null && clientOpenDeals > 0
        ? [{ key: 'open', value: formatShellCount(clientOpenDeals, 'сделка', 'сделки', 'сделок'), caption: 'Открытых сделок' }]
        : []),
      {
        key: 'due',
        value: dueOverdue > 0 ? String(dueOverdue) : dueToday > 0 ? String(dueToday) : '—',
        caption: 'След. контакт',
        note: dueLabel,
        ...(dueOverdue > 0 ? { tone: 'rose' as const } : dueToday > 0 ? { tone: 'amber' as const } : {}),
      },
    ]
  }

  if (kind === 'shop-orders') {
    let amount = 0
    let openCount = 0
    let counted = 0
    const statusField = shop?.statusFieldId ? table?.fields.find(field => field.id === shop.statusFieldId) : undefined
    const terminal = new Set(shop?.terminalStatuses ?? [])
    const totalFieldId = resolveShopOrderTotalFieldId(shop, table)
    for (const row of rows) {
      const summary = (row as BuilderV2DataRecord).summary
      let rowAmount: number | null = summary?.amount != null && Number.isFinite(summary.amount) ? summary.amount : null
      if (rowAmount == null && totalFieldId) {
        const raw = row.values[totalFieldId]
        if (typeof raw === 'number' && Number.isFinite(raw)) rowAmount = raw
      }
      if (rowAmount != null) {
        amount += rowAmount
        counted += 1
      }
      const status = shop?.statusFieldId ? String(row.values[shop.statusFieldId] ?? '') : ''
      if (status && !terminal.has(status)) openCount += 1
      else if (!status) openCount += 1
    }
    const avg = counted > 0 ? amount / counted : 0
    return [
      ...(amount > 0 ? [{ key: 'sum', value: formatShellMoney(amount), caption: 'Сумма заказов' }] : []),
      ...(openCount > 0 ? [{ key: 'open', value: String(openCount), caption: 'В работе' }] : []),
      ...(avg > 0 ? [{ key: 'avg', value: formatShellMoney(avg), caption: 'Средний чек' }] : []),
    ].filter(metric => metricVisible(metric.value))
  }

  return []
}

export function resolveShopOrderTotalFieldId(shop?: NonNullable<AppV2['shop']>, table?: BuilderV2Table): string | undefined {
  if (!table) return undefined
  if (shop?.orderTitleFieldId) {
    const byBinding = table.fields.find(field => field.id !== shop.orderTitleFieldId && /^(?:сумма|итого|total)$/iu.test(field.name.trim()))
    if (byBinding) return byBinding.id
  }
  return table.fields.find(field =>
    ['number', 'formula', 'rollup'].includes(field.type) && /^(?:сумма(?: заказа)?|итого|total)(?:\s|[,(_]|$)/iu.test(field.name.trim())
      && !/^(?:сумма (?:позиции|строки))/iu.test(field.name.trim())
  )?.id
}

export function resolveShopOrderCustomerFieldId(table?: BuilderV2Table): string | undefined {
  // Prefer «Имя клиента» / requestName over empty «Покупатель» leftover columns.
  return table?.fields.find(field => /^(?:имя(?:\s+клиента|\s+заказчика)?|request\s*name)$/iu.test(field.name.trim()))?.id
    ?? table?.fields.find(field => /^(?:клиент|покупатель)$/iu.test(field.name.trim()))?.id
}

export function buildListShellMeta(input: ShellMetricsInput): string | undefined {
  const { kind, page, inventory, flower } = input
  const rows = rowsOf(input)
  const total = page?.total ?? rows.length
  if (kind === 'flower-receipt') {
    return 'Партии и закупочные цены'
  }
  if (kind === 'flower-writeoffs') {
    return formatShellCount(total, 'списание', 'списания', 'списаний')
  }
  if (kind === 'flower-bouquets') {
    return formatShellCount(total, 'букет', 'букета', 'букетов')
  }
  if (kind === 'flower-kassa') {
    return 'Найдите позицию или нажмите на избранное, чтобы собрать букет'
  }
  if (kind === 'flower-sales') {
    return formatShellCount(total, 'продажа', 'продажи', 'продаж')
  }
  if (kind === 'flower-orders') {
    return formatShellCount(total, 'заказ', 'заказа', 'заказов')
  }
  if (kind === 'flower-items' && flower) {
    const spoil = flowerAttentionCount(rows, flower)
    return spoil > 0
      ? `${formatShellCount(total, 'позиция', 'позиции', 'позиций')} · ${formatShellCount(spoil, 'позицию пора списать', 'позиции пора списать', 'позиций пора списать')}`
      : formatShellCount(total, 'позиция', 'позиции', 'позиций')
  }
  if (kind === 'inventory-items' && inventory) {
    const warehouses = new Set<string>()
    for (const row of rows) {
      const wh = row.values[inventory.itemWarehouseFieldId]
      const whKey = typeof wh === 'string' ? wh : Array.isArray(wh) ? wh.find((id): id is string => typeof id === 'string') : ''
      if (whKey) warehouses.add(whKey)
    }
    const whCount = warehouses.size
    return `${formatShellCount(total, 'товар', 'товара', 'товаров')}${whCount ? ` · ${formatShellCount(whCount, 'склад', 'склада', 'складов')}` : ''}`
  }
  if (kind === 'crm-clients') {
    return formatShellCount(total, 'клиент', 'клиента', 'клиентов')
  }
  if (kind === 'shop-orders') {
    return formatShellCount(total, 'заказ', 'заказа', 'заказов')
  }
  if (kind === 'crm-board') {
    return formatShellCount(total, 'сделка', 'сделки', 'сделок')
  }
  if (kind === 'inventory-purchases' && inventory) {
    const suppliers = new Set<string>()
    for (const row of rows) {
      const raw = inventory.purchaseSupplierFieldId ? row.values[inventory.purchaseSupplierFieldId] : null
      const id = typeof raw === 'string' ? raw
        : Array.isArray(raw) ? raw.find((value): value is string => typeof value === 'string' && Boolean(value))
          : undefined
      if (id) suppliers.add(id)
    }
    const supplierCount = suppliers.size
    return `${formatShellCount(total, 'заказ', 'заказа', 'заказов')}${
      supplierCount ? ` · ${formatShellCount(supplierCount, 'поставщик', 'поставщика', 'поставщиков')}` : ''
    }`
  }
  if (INVENTORY_KINDS.has(kind)) {
    return formatShellCount(total, 'запись', 'записи', 'записей')
  }
  return undefined
}

export function buildListShellTabs(input: ShellMetricsInput & { activeTab: string }): { tabs: ShellTab[]; defaultTab: string } | null {
  const { kind, page, inventory, flower, table, activeTab, lowStockCount } = input
  const rows = rowsOf(input)

  if (kind === 'flower-items' && flower) {
    const typeField = table?.fields.find(field => field.id === flower.itemTypeFieldId)
    const types = (typeField?.choices ?? []).filter(choice => choice.name)
    const byType = new Map<string, number>()
    for (const row of rows) {
      const key = String(row.values[flower.itemTypeFieldId] ?? '')
      if (key) byType.set(key, (byType.get(key) ?? 0) + 1)
    }
    const spoil = flowerSpoilCount(rows, flower)
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: page?.total ?? rows.length },
        ...(spoil > 0 ? [{ id: 'spoil', label: 'Пора списать', count: spoil }] : []),
        ...types.map(choice => ({
          id: choice.id,
          label: flowerTypeChipLabel(choice.name),
          count: byType.get(choice.id) ?? 0,
        })),
      ],
    }
  }

  if (kind === 'flower-writeoffs' && flower) {
    const totalCount = page?.total ?? rows.length
    const countFor = (period: string) => applyListShellFilters('flower-writeoffs', { reason: ALL, period }, rows, { flower }).length
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: totalCount },
        { id: 'today', label: 'Сегодня', count: countFor('today') },
        { id: '7d', label: 'Неделя', count: countFor('7d') },
        { id: 'month', label: 'Месяц', count: countFor('month') },
        { id: '30d', label: 'Период', count: countFor('30d') },
      ],
    }
  }

  if (kind === 'flower-bouquets') {
    return {
      defaultTab: 'all',
      tabs: [{ id: 'all', label: 'Все', count: page?.total ?? rows.length }],
    }
  }

  if (kind === 'flower-sales' && flower) {
    const totalCount = page?.total ?? rows.length
    const countFor = (period: string) => applyListShellFilters('flower-sales', { period }, rows, { flower }).length
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: totalCount },
        { id: 'today', label: 'Сегодня', count: countFor('today') },
        { id: '7d', label: 'Неделя', count: countFor('7d') },
        { id: 'month', label: 'Месяц', count: countFor('month') },
        { id: '30d', label: 'Период', count: countFor('30d') },
      ],
    }
  }

  if (kind === 'flower-orders' && flower?.orderStatusFieldId) {
    const statusField = table?.fields.find(field => field.id === flower.orderStatusFieldId)
    const choices = statusField?.choices ?? []
    const byStatus = new Map<string, number>()
    for (const row of rows) {
      const status = String(row.values[flower.orderStatusFieldId!] ?? '')
      if (status) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
    }
    const totalCount = page?.total ?? rows.length
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: totalCount },
        ...choices.map(choice => ({
          id: choice.id,
          label: choice.id === flower.orderStatusNew ? 'Новый' : choice.name,
          count: byStatus.get(choice.id) ?? 0,
        })),
      ],
    }
  }

  if (kind === 'inventory-items' && inventory) {
    const low = lowStockCount ?? rows.filter(row => row.values[inventory.itemLowFieldId] === true).length
    const categoryField = table?.fields.find(field => field.id === inventory.itemCategoryFieldId)
    const categories = (categoryField?.choices ?? []).filter(choice => choice.name)
    const byCategory = new Map<string, number>()
    for (const row of rows) {
      const key = String(row.values[inventory.itemCategoryFieldId] ?? '')
      if (key) byCategory.set(key, (byCategory.get(key) ?? 0) + 1)
    }
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: page?.total ?? rows.length },
        { id: 'low', label: 'Ниже минимума', count: low },
        ...categories.map(choice => ({ id: choice.id, label: choice.name, count: byCategory.get(choice.id) ?? 0 })),
      ],
    }
  }

  if (kind === 'inventory-movements' && inventory) {
    const typeField = table?.fields.find(field => field.id === inventory.movementTypeFieldId)
    const choices = (typeField?.choices ?? []).filter(choice => ['Приход', 'Расход', 'Списание', 'Перемещение'].includes(choice.name))
    if (!choices.length) return null
    const byType = new Map<string, number>()
    for (const row of rows) {
      const typeRaw = row.values[inventory.movementTypeFieldId]
      const key = typeof typeRaw === 'string' ? typeRaw : ''
      if (key) byType.set(key, (byType.get(key) ?? 0) + 1)
    }
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: page?.total ?? rows.length },
        ...choices.map(choice => ({ id: choice.id, label: choice.name, count: byType.get(choice.id) ?? 0 })),
      ],
    }
  }

  if (kind === 'inventory-purchases' && inventory?.purchaseStatusFieldId) {
    const statusField = table?.fields.find(field => field.id === inventory.purchaseStatusFieldId)
    const choices = statusField?.choices ?? []
    if (choices.length < 2) return null
    const byStatus = new Map<string, number>()
    for (const row of rows) {
      const status = String(row.values[inventory.purchaseStatusFieldId] ?? '')
      if (status) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
    }
    // Hide empty terminal tabs like «Отменено 0» — they add noise without a filter target.
    const visibleChoices = choices.filter(choice => {
      const count = byStatus.get(choice.id) ?? 0
      if (count > 0) return true
      if (/отмен/i.test(choice.name)) return false
      return true
    })
    return {
      defaultTab: activeTab && (activeTab === 'all' || byStatus.has(activeTab)) ? activeTab : 'all',
      tabs: [
        { id: 'all', label: 'Все', count: page?.total ?? rows.length },
        ...visibleChoices.map(choice => ({ id: choice.id, label: choice.name, count: byStatus.get(choice.id) ?? 0 })),
      ],
    }
  }

  if (kind === 'inventory-counts' && inventory?.countStatusFieldId) {
    let draft = 0
    let posted = 0
    for (const row of rows) {
      const status = String(row.values[inventory.countStatusFieldId] ?? '')
      if (inventory.countStatusDraft && status === inventory.countStatusDraft) draft += 1
      else if (inventory.countStatusPosted && status === inventory.countStatusPosted) posted += 1
    }
    return {
      defaultTab: 'all',
      tabs: [
        { id: 'all', label: 'Все', count: page?.total ?? rows.length },
        { id: 'draft', label: 'Черновики', count: draft },
        { id: 'posted', label: 'Проведено', count: posted },
      ],
    }
  }

  return null
}

/** Client-side tab filter applied to collection rows inside the shell. */
export function filterListShellRows(
  kind: ListShellKind,
  tab: string,
  rows: readonly AppV2Record[],
  inventory?: NonNullable<AppV2['inventory']>,
  flower?: NonNullable<AppV2['flower']>,
): readonly AppV2Record[] {
  if (tab === 'all' || !tab) return rows
  if (kind === 'flower-items' && flower) {
    if (tab === 'spoil') {
      return rows.filter(row => {
        const type = String(row.values[flower.itemTypeFieldId] ?? '')
        if (type === flower.typePack) return false
        return String(row.values[flower.itemFreshnessFieldId] ?? '') === flower.freshnessSpoil
      })
    }
    return rows.filter(row => String(row.values[flower.itemTypeFieldId] ?? '') === tab)
  }
  if (kind === 'flower-writeoffs' && flower) {
    return rows.filter(row => String(row.values[flower.movementReasonFieldId] ?? '') === tab)
  }
  if (kind === 'inventory-items' && inventory) {
    if (tab === 'low') return rows.filter(row => row.values[inventory.itemLowFieldId] === true)
    return rows.filter(row => String(row.values[inventory.itemCategoryFieldId] ?? '') === tab)
  }
  if (kind === 'inventory-movements' && inventory) {
    return rows.filter(row => row.values[inventory.movementTypeFieldId] === tab)
  }
  if (kind === 'inventory-purchases' && inventory?.purchaseStatusFieldId) {
    const statusFieldId = inventory.purchaseStatusFieldId
    return rows.filter(row => String(row.values[statusFieldId] ?? '') === tab)
  }
  if (kind === 'inventory-counts' && inventory?.countStatusFieldId) {
    const statusFieldId = inventory.countStatusFieldId
    if (tab === 'draft' && inventory.countStatusDraft) {
      return rows.filter(row => String(row.values[statusFieldId] ?? '') === inventory.countStatusDraft)
    }
    if (tab === 'posted' && inventory.countStatusPosted) {
      return rows.filter(row => String(row.values[statusFieldId] ?? '') === inventory.countStatusPosted)
    }
  }
  return rows
}

export function filterInventoryItemRows(
  rows: readonly AppV2Record[],
  inventory: NonNullable<AppV2['inventory']>,
  options: { warehouse?: string; category?: string },
): readonly AppV2Record[] {
  return rows.filter(row => {
    if (options.warehouse && options.warehouse !== 'all') {
      const wh = String(row.values[inventory.itemWarehouseFieldId] ?? '')
      if (wh !== options.warehouse) return false
    }
    if (options.category && options.category !== 'all') {
      const cat = String(row.values[inventory.itemCategoryFieldId] ?? '')
      if (cat !== options.category) return false
    }
    return true
  })
}

const ALL = 'all'

function cellId(row: AppV2Record, fieldId: string | undefined): string {
  if (!fieldId) return ''
  const raw = row.values[fieldId]
  if (typeof raw === 'string') return raw
  if (Array.isArray(raw)) return raw.find((value): value is string => typeof value === 'string' && Boolean(value)) ?? ''
  return String(raw ?? '')
}

/** Default filter values for a shell kind (all → no filter). */
export function defaultListShellFilters(defs: readonly ListFilterDef[]): Record<string, string> {
  const next: Record<string, string> = {}
  for (const filter of defs) next[filter.id] = filter.allId ?? ALL
  return next
}

/** Build Glide panel filters from fields already present on each list. */
export function buildListShellFilters(input: ShellMetricsInput & {
  supplierOrderCounts?: ReadonlyMap<string, number>
  clientDealCounts?: ReadonlyMap<string, number>
}): ListFilterDef[] {
  const { kind, page, inventory, flower, shop, table, lowStockCount, supplierOrderCounts, clientDealCounts } = input
  const rows = rowsOf(input)
  const total = page?.total ?? rows.length
  const defs: ListFilterDef[] = []

  if (kind === 'flower-items' && flower) {
    const spoil = flowerSpoilCount(rows, flower)
    defs.push({
      id: 'freshness',
      label: 'Свежесть',
      options: [
        { id: ALL, label: 'Все', count: total },
        { id: 'spoil', label: 'Пора списать', count: spoil },
      ],
    })
    const typeField = table?.fields.find(field => field.id === flower.itemTypeFieldId)
    const types = (typeField?.choices ?? []).filter(choice => choice.name)
    if (types.length) {
      const byType = new Map<string, number>()
      for (const row of rows) {
        const key = String(row.values[flower.itemTypeFieldId] ?? '')
        if (key) byType.set(key, (byType.get(key) ?? 0) + 1)
      }
      defs.push({
        id: 'type',
        label: 'Тип',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...types.map(choice => ({
            id: choice.id,
            label: flowerTypeChipLabel(choice.name),
            count: byType.get(choice.id) ?? 0,
          })),
        ],
      })
    }
    return defs
  }

  if (kind === 'flower-writeoffs' && flower) {
    const reasonField = table?.fields.find(field => field.id === flower.movementReasonFieldId)
    const reasons = (reasonField?.choices ?? []).filter(choice => choice.name)
    if (reasons.length) {
      const byReason = new Map<string, number>()
      for (const row of rows) {
        const key = String(row.values[flower.movementReasonFieldId] ?? '')
        if (key) byReason.set(key, (byReason.get(key) ?? 0) + 1)
      }
      defs.push({
        id: 'reason',
        label: 'Причина',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...reasons.map(choice => ({
            id: choice.id,
            label: choice.name,
            count: byReason.get(choice.id) ?? 0,
          })),
        ],
      })
    }
    defs.push({
      id: 'period',
      label: 'Период',
      options: [
        { id: ALL, label: 'Все даты' },
        { id: 'today', label: 'Сегодня' },
        { id: '7d', label: 'Неделя' },
        { id: 'month', label: 'Месяц' },
        { id: '30d', label: 'Период' },
      ],
    })
    return defs
  }

  if (kind === 'inventory-items' && inventory) {
    const low = lowStockCount ?? rows.filter(row => row.values[inventory.itemLowFieldId] === true).length
    defs.push({
      id: 'stock',
      label: 'Остаток',
      options: [
        { id: ALL, label: 'Все', count: total },
        { id: 'low', label: 'Ниже минимума', count: low },
      ],
    })
    const warehouses = new Map<string, { label: string; count: number }>()
    for (const row of rows) {
      const id = cellId(row, inventory.itemWarehouseFieldId)
      if (!id) continue
      const label = (row as BuilderV2DataRecord).display?.[inventory.itemWarehouseFieldId] || id
      const prev = warehouses.get(id)
      warehouses.set(id, { label, count: (prev?.count ?? 0) + 1 })
    }
    if (warehouses.size > 1) {
      defs.push({
        id: 'warehouse',
        label: 'Склад',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...[...warehouses.entries()].map(([id, value]) => ({ id, label: value.label, count: value.count })),
        ],
      })
    }
    const categoryField = table?.fields.find(field => field.id === inventory.itemCategoryFieldId)
    const categories = (categoryField?.choices ?? []).filter(choice => choice.name)
    if (categories.length > 1) {
      const byCategory = new Map<string, number>()
      for (const row of rows) {
        const key = String(row.values[inventory.itemCategoryFieldId] ?? '')
        if (key) byCategory.set(key, (byCategory.get(key) ?? 0) + 1)
      }
      defs.push({
        id: 'category',
        label: 'Категория',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...categories.map(choice => ({ id: choice.id, label: choice.name, count: byCategory.get(choice.id) ?? 0 })),
        ],
      })
    }
    return defs
  }

  if (kind === 'inventory-movements' && inventory) {
    const typeField = table?.fields.find(field => field.id === inventory.movementTypeFieldId)
    const choices = (typeField?.choices ?? []).filter(choice => ['Приход', 'Расход', 'Списание', 'Перемещение'].includes(choice.name))
    if (choices.length) {
      const byType = new Map<string, number>()
      for (const row of rows) {
        const key = typeof row.values[inventory.movementTypeFieldId] === 'string' ? String(row.values[inventory.movementTypeFieldId]) : ''
        if (key) byType.set(key, (byType.get(key) ?? 0) + 1)
      }
      defs.push({
        id: 'type',
        label: 'Тип',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...choices.map(choice => ({ id: choice.id, label: choice.name, count: byType.get(choice.id) ?? 0 })),
        ],
      })
    }
    return defs
  }

  if (kind === 'inventory-purchases' && inventory?.purchaseStatusFieldId) {
    const statusField = table?.fields.find(field => field.id === inventory.purchaseStatusFieldId)
    const choices = (statusField?.choices ?? []).filter(choice => {
      const count = rows.filter(row => String(row.values[inventory.purchaseStatusFieldId!] ?? '') === choice.id).length
      if (count > 0) return true
      return !/отмен/i.test(choice.name)
    })
    if (choices.length >= 2) {
      const byStatus = new Map<string, number>()
      for (const row of rows) {
        const status = String(row.values[inventory.purchaseStatusFieldId] ?? '')
        if (status) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
      }
      defs.push({
        id: 'status',
        label: 'Статус',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...choices.map(choice => ({ id: choice.id, label: choice.name, count: byStatus.get(choice.id) ?? 0 })),
        ],
      })
    }
    return defs
  }

  if (kind === 'inventory-counts' && inventory?.countStatusFieldId) {
    let draft = 0
    let posted = 0
    for (const row of rows) {
      const status = String(row.values[inventory.countStatusFieldId] ?? '')
      if (inventory.countStatusDraft && status === inventory.countStatusDraft) draft += 1
      else if (inventory.countStatusPosted && status === inventory.countStatusPosted) posted += 1
    }
    defs.push({
      id: 'status',
      label: 'Статус',
      options: [
        { id: ALL, label: 'Все', count: total },
        { id: 'draft', label: 'Черновики', count: draft },
        { id: 'posted', label: 'Проведено', count: posted },
      ],
    })
    return defs
  }

  if (kind === 'inventory-suppliers') {
    let withOrders = 0
    for (const row of rows) {
      if ((supplierOrderCounts?.get(row.id) ?? 0) > 0) withOrders += 1
    }
    defs.push({
      id: 'activity',
      label: 'Активность',
      options: [
        { id: ALL, label: 'Все', count: total },
        { id: 'with-orders', label: 'С заказами', count: withOrders },
        { id: 'without-orders', label: 'Без заказов', count: Math.max(0, total - withOrders) },
      ],
    })
    return defs
  }

  if (kind === 'crm-clients') {
    let withDeals = 0
    for (const row of rows) {
      if ((clientDealCounts?.get(row.id) ?? 0) > 0) withDeals += 1
    }
    defs.push({
      id: 'deals',
      label: 'Сделки',
      options: [
        { id: ALL, label: 'Все', count: total },
        { id: 'with-deals', label: 'Со сделками', count: withDeals },
        { id: 'without-deals', label: 'Без сделок', count: Math.max(0, total - withDeals) },
      ],
    })
    return defs
  }

  if (kind === 'shop-orders' && shop?.statusFieldId) {
    const statusField = table?.fields.find(field => field.id === shop.statusFieldId)
    const choices = statusField?.choices ?? []
    if (choices.length >= 2) {
      const byStatus = new Map<string, number>()
      for (const row of rows) {
        const status = String(row.values[shop.statusFieldId] ?? '')
        if (status) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
      }
      defs.push({
        id: 'status',
        label: 'Статус',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...choices.map(choice => ({ id: choice.id, label: choice.name, count: byStatus.get(choice.id) ?? 0 })),
        ],
      })
    }
    return defs
  }

  if (kind === 'flower-orders' && flower?.orderStatusFieldId) {
    const statusField = table?.fields.find(field => field.id === flower.orderStatusFieldId)
    const choices = statusField?.choices ?? []
    if (choices.length >= 2) {
      const byStatus = new Map<string, number>()
      for (const row of rows) {
        const status = String(row.values[flower.orderStatusFieldId!] ?? '')
        if (status) byStatus.set(status, (byStatus.get(status) ?? 0) + 1)
      }
      defs.push({
        id: 'status',
        label: 'Статус',
        options: [
          { id: ALL, label: 'Все', count: total },
          ...choices.map(choice => ({
            id: choice.id,
            label: choice.id === flower.orderStatusNew ? 'Новый' : choice.name,
            count: byStatus.get(choice.id) ?? 0,
          })),
        ],
      })
    }
    return defs
  }

  return defs
}

/** Apply Glide panel values to loaded list rows. */
export function applyListShellFilters(
  kind: ListShellKind,
  filters: Record<string, string>,
  rows: readonly AppV2Record[],
  options?: {
    inventory?: NonNullable<AppV2['inventory']>
    flower?: NonNullable<AppV2['flower']>
    shop?: NonNullable<AppV2['shop']>
    supplierOrderCounts?: ReadonlyMap<string, number>
    clientDealCounts?: ReadonlyMap<string, number>
  },
): readonly AppV2Record[] {
  const inventory = options?.inventory
  const flower = options?.flower
  let next = rows

  if (kind === 'flower-items' && flower) {
    const freshness = filters.freshness ?? ALL
    const type = filters.type ?? ALL
    if (freshness === 'spoil') {
      next = next.filter(row => {
        const typeId = String(row.values[flower.itemTypeFieldId] ?? '')
        if (typeId === flower.typePack) return false
        return String(row.values[flower.itemFreshnessFieldId] ?? '') === flower.freshnessSpoil
      })
    }
    if (type !== ALL && type !== 'spoil') next = next.filter(row => String(row.values[flower.itemTypeFieldId] ?? '') === type)
    return next
  }

  if (kind === 'flower-writeoffs' && flower) {
    const reason = filters.reason ?? ALL
    const period = filters.period ?? ALL
    if (reason !== ALL) next = next.filter(row => String(row.values[flower.movementReasonFieldId] ?? '') === reason)
    const cutoff = flowerPeriodCutoff(period)
    if (cutoff) {
      const end = flowerPeriodCutoff('today') ?? cutoff
      next = next.filter(row => {
        const day = flowerMovementDay(row.values[flower.movementDateFieldId])
        if (!day) return false
        if (period === 'today') return day === end
        return day >= cutoff && day <= end
      })
    }
    return next
  }

  if (kind === 'flower-sales' && flower?.saleDateFieldId) {
    const period = filters.period ?? ALL
    const cutoff = flowerPeriodCutoff(period)
    if (cutoff) {
      const end = flowerPeriodCutoff('today') ?? cutoff
      next = next.filter(row => {
        const day = flowerMovementDay(row.values[flower.saleDateFieldId!])
        if (!day) return false
        if (period === 'today') return day === end
        return day >= cutoff && day <= end
      })
    }
    return next
  }

  if (kind === 'inventory-items' && inventory) {
    const stock = filters.stock ?? ALL
    const warehouse = filters.warehouse ?? ALL
    const category = filters.category ?? ALL
    if (stock === 'low') next = next.filter(row => row.values[inventory.itemLowFieldId] === true)
    next = filterInventoryItemRows(next, inventory, { warehouse, category })
    return next
  }

  if (kind === 'inventory-movements' && inventory) {
    const type = filters.type ?? ALL
    if (type !== ALL) next = next.filter(row => row.values[inventory.movementTypeFieldId] === type)
    return next
  }

  if (kind === 'inventory-purchases' && inventory?.purchaseStatusFieldId) {
    const status = filters.status ?? ALL
    if (status !== ALL) {
      const statusFieldId = inventory.purchaseStatusFieldId
      next = next.filter(row => String(row.values[statusFieldId] ?? '') === status)
    }
    return next
  }

  if (kind === 'inventory-counts' && inventory?.countStatusFieldId) {
    const status = filters.status ?? ALL
    const statusFieldId = inventory.countStatusFieldId
    if (status === 'draft' && inventory.countStatusDraft) {
      next = next.filter(row => String(row.values[statusFieldId] ?? '') === inventory.countStatusDraft)
    } else if (status === 'posted' && inventory.countStatusPosted) {
      next = next.filter(row => String(row.values[statusFieldId] ?? '') === inventory.countStatusPosted)
    }
    return next
  }

  if (kind === 'inventory-suppliers') {
    const activity = filters.activity ?? ALL
    if (activity === 'with-orders') {
      next = next.filter(row => (options?.supplierOrderCounts?.get(row.id) ?? 0) > 0)
    } else if (activity === 'without-orders') {
      next = next.filter(row => (options?.supplierOrderCounts?.get(row.id) ?? 0) <= 0)
    }
    return next
  }

  if (kind === 'crm-clients') {
    const deals = filters.deals ?? ALL
    if (deals === 'with-deals') {
      next = next.filter(row => (options?.clientDealCounts?.get(row.id) ?? 0) > 0)
    } else if (deals === 'without-deals') {
      next = next.filter(row => (options?.clientDealCounts?.get(row.id) ?? 0) <= 0)
    }
    return next
  }

  if (kind === 'shop-orders' && options?.shop?.statusFieldId) {
    const status = filters.status ?? ALL
    if (status !== ALL) {
      const statusFieldId = options.shop.statusFieldId
      next = next.filter(row => String(row.values[statusFieldId] ?? '') === status)
    }
    return next
  }

  if (kind === 'flower-orders' && options?.flower?.orderStatusFieldId) {
    const status = filters.status ?? ALL
    if (status !== ALL) {
      const statusFieldId = options.flower.orderStatusFieldId
      next = next.filter(row => String(row.values[statusFieldId] ?? '') === status)
    }
    return next
  }

  return next
}

/** Map desktop quick-tab click onto panel filter values. */
export function listShellTabToFilters(
  kind: ListShellKind,
  tab: string,
  current: Record<string, string>,
): Record<string, string> {
  if (kind === 'flower-items') {
    if (tab === 'spoil') return { ...current, type: ALL, freshness: 'spoil' }
    if (tab === ALL) return { ...current, type: ALL, freshness: ALL }
    return { ...current, type: tab, freshness: ALL }
  }
  if (kind === 'flower-writeoffs' || kind === 'flower-sales') return { ...current, period: tab }
  if (kind === 'inventory-items') {
    if (tab === ALL) return { ...current, stock: ALL, category: ALL }
    if (tab === 'low') return { ...current, stock: 'low', category: ALL }
    return { ...current, stock: ALL, category: tab }
  }
  if (kind === 'inventory-movements') return { ...current, type: tab }
  if (kind === 'inventory-purchases' || kind === 'inventory-counts' || kind === 'shop-orders' || kind === 'flower-orders') {
    return { ...current, status: tab }
  }
  return current
}

export function listShellFiltersToTab(kind: ListShellKind, filters: Record<string, string>): string {
  if (kind === 'flower-items') {
    if ((filters.freshness ?? ALL) === 'spoil') return 'spoil'
    return filters.type ?? ALL
  }
  if (kind === 'flower-writeoffs' || kind === 'flower-sales') return filters.period ?? ALL
  if (kind === 'inventory-items') {
    if ((filters.stock ?? ALL) === 'low') return 'low'
    const category = filters.category ?? ALL
    if (category !== ALL) return category
    return ALL
  }
  if (kind === 'inventory-movements') return filters.type ?? ALL
  if (kind === 'inventory-purchases' || kind === 'inventory-counts' || kind === 'shop-orders' || kind === 'flower-orders') {
    return filters.status ?? ALL
  }
  return ALL
}

export function listShellMetaForCount(kind: ListShellKind, count: number): string {
  switch (kind) {
    case 'inventory-items': return formatShellCount(count, 'товар', 'товара', 'товаров')
    case 'flower-items': return formatShellCount(count, 'позиция', 'позиции', 'позиций')
    case 'flower-receipt': return 'Партии и закупочные цены'
    case 'flower-writeoffs': return formatShellCount(count, 'списание', 'списания', 'списаний')
    case 'flower-bouquets': return formatShellCount(count, 'букет', 'букета', 'букетов')
    case 'flower-kassa': return 'Найдите позицию или нажмите на избранное, чтобы собрать букет'
    case 'flower-sales': return formatShellCount(count, 'продажа', 'продажи', 'продаж')
    case 'flower-orders': return formatShellCount(count, 'заказ', 'заказа', 'заказов')
    case 'crm-clients': return formatShellCount(count, 'клиент', 'клиента', 'клиентов')
    case 'shop-orders':
    case 'inventory-purchases': return formatShellCount(count, 'заказ', 'заказа', 'заказов')
    case 'crm-board': return formatShellCount(count, 'сделка', 'сделки', 'сделок')
    case 'inventory-suppliers': return formatShellCount(count, 'поставщик', 'поставщика', 'поставщиков')
    case 'inventory-counts': return formatShellCount(count, 'документ', 'документа', 'документов')
    case 'inventory-movements': return formatShellCount(count, 'операция', 'операции', 'операций')
  }
}

export function aggregateSupplierStats(stats: Map<string, { orders: number; purchased: number }>): { orders: number; purchased: number } {
  let orders = 0
  let purchased = 0
  for (const value of stats.values()) {
    orders += value.orders
    purchased += value.purchased
  }
  return { orders, purchased }
}

export function inventoryStockListFooter(rows: readonly AppV2Record[], inventory: NonNullable<AppV2['inventory']>): { label: string; units: string; total?: string } | null {
  if (!rows.length) return null
  let units = 0
  let total = 0
  for (const row of rows) {
    const stock = Number(row.values[inventory.itemStockFieldId])
    const cost = Number(row.values[inventory.itemCostFieldId])
    if (Number.isFinite(stock)) units += stock
    if (Number.isFinite(stock) && Number.isFinite(cost)) total += stock * cost
  }
  return {
    label: formatShellCount(rows.length, 'товар', 'товара', 'товаров'),
    units: `${units.toLocaleString('ru-RU')} шт.`,
    ...(total > 0 ? { total: `Итого ${formatShellMoney(total)}` } : {}),
  }
}

export function flowerStockListFooter(rows: readonly AppV2Record[], flower: NonNullable<AppV2['flower']>): { label: string; units: string; total?: string } | null {
  if (!rows.length) return null
  let units = 0
  let total = 0
  for (const row of rows) {
    const stock = Number(row.values[flower.itemStockFieldId])
    const cost = Number(row.values[flower.itemCostFieldId])
    if (Number.isFinite(stock)) units += stock
    if (Number.isFinite(stock) && Number.isFinite(cost)) total += stock * cost
  }
  return {
    label: formatShellCount(rows.length, 'позиция', 'позиции', 'позиций'),
    units: `${units.toLocaleString('ru-RU')} шт.`,
    ...(total > 0 ? { total: `Итого ${formatShellMoney(total)}` } : {}),
  }
}

/** Sum of write-off cost losses for the journal footer. */
export function flowerWriteoffListFooter(rows: readonly AppV2Record[], flower: NonNullable<AppV2['flower']>): { label: string; total: string } | null {
  if (!rows.length) return null
  let total = 0
  for (const row of rows) {
    const cost = Number(row.values[flower.movementCostFieldId])
    if (Number.isFinite(cost) && cost > 0) total += cost
  }
  return {
    label: formatShellCount(rows.length, 'списание', 'списания', 'списаний'),
    total: `Потери ${formatShellMoney(total)}`,
  }
}
