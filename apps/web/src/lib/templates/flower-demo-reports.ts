import type { TemplateValue } from './types'
import { FLOWER_TODAY_DAY } from '../flower-today-shared'
import { addCalendarDays } from '../flower-reports-shared'

type Row = { key: string; values: Record<string, TemplateValue> }

const BOUQUETS = [
  { name: 'Классика 7 роз', price: 1350, cost: 673, composition: '{"lines":[{"name":"Роза красная, 60 см","qty":7},{"name":"Эвкалипт","qty":2},{"name":"Бумага крафт","qty":1}]}', text: '7 роз, 2 эвкалипта' },
  { name: 'Нежные тюльпаны', price: 1020, cost: 507, composition: '{"lines":[{"name":"Тюльпан розовый","qty":9},{"name":"Лента атласная бордо","qty":1}]}', text: '9 тюльпанов' },
  { name: 'Белая хризантема', price: 740, cost: 333, composition: '{"lines":[{"name":"Хризантема белая","qty":5},{"name":"Эвкалипт","qty":3},{"name":"Бумага крафт","qty":1}]}', text: '5 хризантем, 3 эвкалипта' },
  { name: 'Микс витрины', price: 1100, cost: 548, composition: '{"lines":[{"name":"Роза красная, 60 см","qty":3},{"name":"Тюльпан розовый","qty":5},{"name":"Бумага крафт","qty":1}]}', text: '3 розы, 5 тюльпанов' },
  { name: 'Букет дня', price: 856, cost: 428, composition: '{"lines":[{"name":"Хризантема белая","qty":3},{"name":"Тюльпан красный","qty":3},{"name":"Аспидистра","qty":3}]}', text: '3 хризантемы, 3 тюльпана' },
] as const

const CLIENTS = [
  { name: 'Мария', phone: '+7 900 111-22-33' },
  { name: 'Алексей', phone: '+7 900 333-44-55' },
  { name: 'Ольга', phone: '+7 900 444-55-66' },
  { name: 'Елена', phone: '+7 900 666-77-88' },
  { name: 'Дмитрий', phone: '+7 900 777-88-99' },
  { name: 'Наталья', phone: '+7 900 101-20-30' },
  { name: 'Игорь', phone: '+7 900 202-30-40' },
  { name: 'Светлана', phone: '+7 900 404-50-60' },
] as const

const FLORISTS = ['Анна', 'Ольга'] as const
const PAYMENTS = ['Карта', 'Наличные', 'Перевод'] as const

function dayOffset(daysBack: number) {
  return addCalendarDays(FLOWER_TODAY_DAY, -daysBack)
}

function pick<T>(list: readonly T[], index: number) {
  return list[index % list.length]!
}

/** Extra hall sales for the last 30 days (stable keys, no overlap with seed s1–s6). */
export function flowerDemoReportSales(): Row[] {
  const rows: Row[] = []
  for (let day = 1; day <= 29; day += 1) {
    const date = dayOffset(day)
    const count = 1 + (day % 3 === 0 ? 1 : 0)
    for (let n = 0; n < count; n += 1) {
      const bouquet = pick(BOUQUETS, day + n * 3)
      const seller = pick(FLORISTS, day + n)
      const client = pick(CLIENTS, day + n * 2)
      const payment = pick(PAYMENTS, day + n)
      rows.push({
        key: `sr_${day}_${n}`,
        values: {
          name: bouquet.name,
          composition: bouquet.composition,
          compositionText: bouquet.text,
          cost: bouquet.cost,
          markup: 100,
          price: bouquet.price,
          manualPrice: false,
          margin: bouquet.price - bouquet.cost,
          payment,
          date,
          seller,
          clientName: n === 0 ? client.name : '',
          clientPhone: n === 0 ? client.phone : '',
        },
      })
    }
  }
  return rows
}

/** Completed historical orders (stable submission ids). Today's board orders stay in cvety. */
export function flowerDemoReportOrders(): Row[] {
  const rows: Row[] = []
  let number = 980
  for (let day = 1; day <= 28; day += 1) {
    if (day % 2 === 1 && day > 1) continue
    const date = dayOffset(day)
    const bouquet = pick(BOUQUETS, day)
    const client = pick(CLIENTS, day)
    const florist = pick(FLORISTS, day)
    const delivery = day % 3 !== 0
    const total = bouquet.price + (delivery ? 350 : 0)
    const slot = delivery ? pick(['09:00–11:00', '11:00–14:00', '14:00–18:00', '18:00–21:00'] as const, day) : '14:00–18:00'
    const submission = `seed_hist_${day}`
    number -= 1
    rows.push({
      key: `oh_${day}`,
      values: {
        number: `З-${String(number).padStart(4, '0')}`,
        createdAt: date,
        fulfillment: delivery ? 'Доставка' : 'Самовывоз',
        date,
        slot,
        clientName: client.name,
        clientPhone: client.phone,
        recipientOther: false,
        recipientName: '',
        recipientPhone: '',
        address: delivery ? 'Москва, ул. Садовая, 8' : '',
        cardText: day % 5 === 0 ? 'С теплом' : '',
        payment: day % 2 === 0 ? 'Переводом' : 'При получении',
        status: 'Выполнен',
        cart: JSON.stringify({
          requestId: submission,
          items: [{ productId: bouquet.name, kind: 'bouquet', name: bouquet.name, qty: 1, price: bouquet.price, compositionText: bouquet.text }],
        }),
        compositionSnapshot: `1× ${bouquet.name} — ${bouquet.text}`,
        total,
        deliveryFee: delivery ? 350 : 0,
        stockTake: JSON.stringify({ totalCost: bouquet.cost, lines: [{ name: bouquet.name, qty: 1, cost: bouquet.cost }] }),
        statusHistory: [
          `${date}T08:10:00.000Z\tcollecting\t${florist}`,
          `${date}T08:40:00.000Z\tready\t`,
          delivery ? `${date}T09:20:00.000Z\tdelivery\t` : '',
          `${date}T11:00:00.000Z\tdone\t`,
        ].filter(Boolean).join('\n'),
        submissionId: submission,
      },
    })
  }
  return rows
}

/** Spoilage / assembly write-offs across the window. */
export function flowerDemoReportWriteoffs(): Row[] {
  const rows: Row[] = []
  const specs = [
    { day: 1, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -4, reason: 'Сборка', cost: 208, author: 'Анна' },
    { day: 3, item: 'i2', batch: 'b2', name: 'Хризантема белая', qty: -8, reason: 'Увял', cost: 336, author: 'Ольга' },
    { day: 5, item: 'i1', batch: 'b1', name: 'Роза красная, 60 см', qty: -3, reason: 'Брак', cost: 255, author: 'Анна' },
    { day: 8, item: 'i17', batch: 'b17', name: 'Тюльпан микс', qty: -6, reason: 'Увял', cost: 270, author: 'Ольга' },
    { day: 12, item: 'i4', batch: 'b4', name: 'Эвкалипт', qty: -5, reason: 'Сборка', cost: 175, author: 'Анна' },
    { day: 16, item: 'i9', batch: 'b9', name: 'Роза белая, 60 см', qty: -2, reason: 'Брак', cost: 170, author: 'Ольга' },
    { day: 21, item: 'i20', batch: 'b20', name: 'Альстромерия розовая', qty: -7, reason: 'Увял', cost: 245, author: 'Анна' },
    { day: 25, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -3, reason: 'Сборка', cost: 156, author: 'Ольга' },
  ] as const
  for (const spec of specs) {
    rows.push({
      key: `mw_${spec.day}`,
      values: {
        name: `Списание · ${spec.name}`,
        kind: 'Списание',
        item: { rowKey: spec.item },
        batch: { rowKey: spec.batch },
        qty: spec.qty,
        date: dayOffset(spec.day),
        note: '',
        reason: spec.reason,
        cost: spec.cost,
        author: spec.author,
      },
    })
  }
  return rows
}

/** Patch today's open orders with florist notes so «Флористы» and board stay coherent. */
export function flowerDemoTodayOrderPatches(): Record<string, Partial<Record<string, TemplateValue>>> {
  return {
    o2: { statusHistory: '2026-12-03T09:10:00.000Z\tcollecting\tАнна' },
    o4: { statusHistory: '2026-12-03T08:40:00.000Z\tcollecting\tОльга\n2026-12-03T09:05:00.000Z\tready\t' },
    o5: { statusHistory: '2026-12-03T07:50:00.000Z\tcollecting\tАнна\n2026-12-03T08:20:00.000Z\tready\t\n2026-12-03T09:00:00.000Z\tdelivery\t' },
    o6: { statusHistory: '2026-12-03T08:00:00.000Z\tcollecting\tОльга\n2026-12-03T08:30:00.000Z\tready\t\n2026-12-03T09:15:00.000Z\tdone\t' },
  }
}
