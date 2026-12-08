import type { TemplateValue } from './types'
import { flowerTodayDay, flowerTodayNow } from '../flower-today-shared'
import { addCalendarDays } from '../flower-reports-shared'

type Row = { key: string; values: Record<string, TemplateValue> }

/** Staff names — distinct from client holiday names (Анна, Ольга, …). */
export const FLOWER_DEMO_FLORISTS = ['Катя', 'Марина'] as const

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

const PAYMENTS = ['Карта', 'Наличные', 'Перевод'] as const

function dayOffset(daysBack: number) {
  return addCalendarDays(flowerTodayDay(), -daysBack)
}

function pick<T>(list: readonly T[], index: number) {
  return list[index % list.length]!
}

/**
 * Hall sales for the previous ~60 days.
 * Skip day 2 only (01.12 already has s5–s6). Keep day 1 so «к вчера» stays realistic.
 * Prior window uses the same density with a mild ~8% price trim so deltas stay ~±5–20%.
 */
export function flowerDemoReportSales(): Row[] {
  const rows: Row[] = []
  for (let day = 1; day <= 59; day += 1) {
    if (day === 2) continue
    const date = dayOffset(day)
    const prior = day >= 30
    // Extra hall tickets yesterday so «Сегодня» vs «к вчера» stays in a sane band.
    const count = (day === 1 ? 3 : 1) + (day % 3 === 0 ? 1 : 0) + (day % 7 === 0 ? 1 : 0)
    for (let n = 0; n < count; n += 1) {
      const bouquet = pick(BOUQUETS, day + n * 3)
      const seller = pick(FLOWER_DEMO_FLORISTS, day + n)
      const client = pick(CLIENTS, day + n * 2)
      const payment = pick(PAYMENTS, day + n)
      const scale = prior ? 0.92 : 1
      const price = Math.round(bouquet.price * scale)
      const cost = Math.round(bouquet.cost * scale)
      rows.push({
        key: `sr_${day}_${n}`,
        values: {
          name: bouquet.name,
          composition: bouquet.composition,
          compositionText: bouquet.text,
          cost,
          markup: 100,
          price,
          manualPrice: false,
          margin: price - cost,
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

/** Completed historical orders across ~60 days (stable submission ids). */
export function flowerDemoReportOrders(): Row[] {
  const rows: Row[] = []
  let number = 980
  for (let day = 2; day <= 58; day += 1) {
    // Same cadence both windows (skip odd days); today orders stay in cvety.
    if (day % 2 === 1) continue
    const date = dayOffset(day)
    const prior = day >= 30
    const bouquet = pick(BOUQUETS, day)
    const client = pick(CLIENTS, day)
    const florist = pick(FLOWER_DEMO_FLORISTS, day)
    const delivery = day % 3 !== 0
    const scale = prior ? 0.92 : 1
    const price = Math.round(bouquet.price * scale)
    const cost = Math.round(bouquet.cost * scale)
    const fee = delivery ? 350 : 0
    const total = price + fee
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
          items: [{ productId: bouquet.name, kind: 'bouquet', name: bouquet.name, qty: 1, price, compositionText: bouquet.text }],
        }),
        compositionSnapshot: `1× ${bouquet.name} — ${bouquet.text}`,
        total,
        deliveryFee: fee,
        stockTake: JSON.stringify({ totalCost: cost, lines: [{ name: bouquet.name, qty: 1, cost }] }),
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

/**
 * Spoilage / assembly write-offs across ~60 days.
 * Prior totals stay within ~10–20% of the current window (incl. cvety m2b/m3c ≈ 1 310 ₽).
 */
export function flowerDemoReportWriteoffs(): Row[] {
  const rows: Row[] = []
  const specs = [
    { day: 1, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -4, reason: 'Сборка', cost: 208, author: 'Катя' },
    { day: 3, item: 'i2', batch: 'b2', name: 'Хризантема белая', qty: -8, reason: 'Увял', cost: 336, author: 'Марина' },
    { day: 5, item: 'i1', batch: 'b1', name: 'Роза красная, 60 см', qty: -3, reason: 'Брак', cost: 255, author: 'Катя' },
    { day: 8, item: 'i17', batch: 'b17', name: 'Тюльпан микс', qty: -6, reason: 'Увял', cost: 270, author: 'Марина' },
    { day: 12, item: 'i4', batch: 'b4', name: 'Эвкалипт', qty: -5, reason: 'Сборка', cost: 175, author: 'Катя' },
    { day: 16, item: 'i9', batch: 'b9', name: 'Роза белая, 60 см', qty: -2, reason: 'Брак', cost: 170, author: 'Марина' },
    { day: 21, item: 'i20', batch: 'b20', name: 'Альстромерия розовая', qty: -7, reason: 'Увял', cost: 245, author: 'Катя' },
    { day: 25, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -3, reason: 'Сборка', cost: 156, author: 'Марина' },
    // Previous period — keep total near current (~3.1k incl. seed m2b/m3c)
    { day: 32, item: 'i2', batch: 'b2', name: 'Хризантема белая', qty: -10, reason: 'Увял', cost: 420, author: 'Катя' },
    { day: 34, item: 'i1', batch: 'b1', name: 'Роза красная, 60 см', qty: -5, reason: 'Брак', cost: 425, author: 'Марина' },
    { day: 36, item: 'i1', batch: 'b1', name: 'Роза красная, 60 см', qty: -4, reason: 'Брак', cost: 340, author: 'Марина' },
    { day: 39, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -6, reason: 'Сборка', cost: 312, author: 'Катя' },
    { day: 41, item: 'i4', batch: 'b4', name: 'Эвкалипт', qty: -8, reason: 'Сборка', cost: 280, author: 'Катя' },
    { day: 44, item: 'i2', batch: 'b2', name: 'Хризантема белая', qty: -7, reason: 'Увял', cost: 294, author: 'Марина' },
    { day: 47, item: 'i17', batch: 'b17', name: 'Тюльпан микс', qty: -6, reason: 'Увял', cost: 270, author: 'Марина' },
    { day: 50, item: 'i20', batch: 'b20', name: 'Альстромерия розовая', qty: -5, reason: 'Увял', cost: 175, author: 'Катя' },
    { day: 52, item: 'i3', batch: 'b3', name: 'Тюльпан розовый', qty: -4, reason: 'Сборка', cost: 208, author: 'Катя' },
    { day: 56, item: 'i9', batch: 'b9', name: 'Роза белая, 60 см', qty: -3, reason: 'Брак', cost: 255, author: 'Марина' },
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
  const stamp = (hour: number, minute: number) => {
    const at = flowerTodayNow()
    at.setHours(hour, minute, 0, 0)
    return at.toISOString()
  }
  return {
    o2: { statusHistory: `${stamp(9, 10)}\tcollecting\tКатя` },
    o4: { statusHistory: `${stamp(8, 40)}\tcollecting\tМарина\n${stamp(9, 5)}\tready\t` },
    o5: { statusHistory: `${stamp(7, 50)}\tcollecting\tКатя\n${stamp(8, 20)}\tready\t\n${stamp(9, 0)}\tdelivery\t` },
    o6: { statusHistory: `${stamp(8, 0)}\tcollecting\tМарина\n${stamp(8, 30)}\tready\t\n${stamp(9, 15)}\tdone\t` },
  }
}
