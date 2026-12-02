import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'

export function isBuilderV2ContactTable(table?: BuilderV2Table) {
  return Boolean(table && /^(клиенты|контакты|customers|clients|contacts)$/iu.test(table.name.trim()))
}

export function isBuilderV2OrderTable(table?: BuilderV2Table) {
  return Boolean(table && /^(заказы|позиции заказов|orders|order items)$/iu.test(table.name.trim()))
}

/** Header mark on a contact record. Salon cards already show the portrait, so a second people icon is not added. */
export function builderV2HeaderProfile(app: AppV2, screenId: string, tables: readonly BuilderV2Table[], record: unknown) {
  const booking = app.booking
  if (booking && (screenId === booking.customerScreenId || screenId === booking.masterScreenId)) return false
  return Boolean(record && isBuilderV2ContactProfile(app, screenId, tables))
}

export function isBuilderV2ContactProfile(app: AppV2, screenId: string, tables: readonly BuilderV2Table[]) {
  // CRM client/deal cards reuse the shared order-detail composition, not the stacked profile shell.
  if (app.crm && (screenId === app.crm.clientScreenId || screenId === app.crm.dealScreenId)) return false
  const screen = app.screens.find(screen => screen.id === screenId)
  return Boolean(screen?.recordTitleFieldId && isBuilderV2ContactTable(tables.find(table => table.id === screen.contextTableId)))
}

/** Record screens that share the shop order-detail layout (orders + CRM deal/client + inventory item). */
export function isBuilderV2BusinessDetail(app: AppV2, screenId: string, table?: BuilderV2Table) {
  if (isBuilderV2OrderTable(table)) return true
  const crm = app.crm
  if (crm && (screenId === crm.dealScreenId || screenId === crm.clientScreenId)) return true
  return Boolean(app.inventory && screenId === app.inventory.itemScreenId)
}

export function builderV2Initials(name: string) {
  return name.trim().split(/\s+/u, 2).map(word => Array.from(word)[0] ?? '').join('').toLocaleUpperCase('ru-RU')
}

export function builderV2RecordTone(id: string) {
  let hash = 0
  for (const letter of id) hash = (Math.imul(hash, 31) + letter.codePointAt(0)!) >>> 0
  return ['sky', 'violet', 'mint', 'amber', 'rose'][hash % 5]
}

export function builderV2StatusTone(label: string) {
  const value = label.trim().toLocaleLowerCase('ru-RU').replaceAll('ё', 'е')
  if (/^(?:доставлен[оа]?|выполнен[оа]?|завершен[оа]?|выдан[оа]?|оплачен[оа]?|получен[оа]?|свежий|норма|delivered|completed|done|paid|received)$/u.test(value)) return 'mint'
  if (/^(?:заказан[оа]?|скоро продать|внимание|увял|прочее|ordered)$/u.test(value)) return 'amber'
  if (/^(?:отменен[оа]?|отказ|отмен[аы]|возврат|мало|заканчивается|срочно|списать|брак|просрочен[оа]?|cancelled|canceled|returned)$/u.test(value) || value.startsWith('ниже минимума')) return 'rose'
  if (/^(?:в работе|собирается|ожидает(?: .+)?|ожидание|pending|processing|in progress)$/u.test(value)) return 'amber'
  if (/^(?:отправлен[оа]?|в пути|в доставке|витрина|shipped|in transit)$/u.test(value)) return 'sky'
  return 'neutral'
}

export function builderV2ContactHref(type: string | undefined, value: unknown) {
  if (typeof value !== 'string') return
  const normalized = value.trim()
  if (type === 'email' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(normalized)) {
    return `mailto:${encodeURIComponent(normalized).replace('%40', '@')}`
  }
  if (type === 'phone' && /^\+?[\d\s().-]+$/u.test(normalized)) {
    const number = normalized.replace(/[^\d+]/gu, '')
    if (/^\+?\d{5,15}$/u.test(number)) return `tel:${number}`
  }
}
