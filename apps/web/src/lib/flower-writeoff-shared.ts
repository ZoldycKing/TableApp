import type { AppV2, AppV2Json } from '@tableapp/schema/app-v2'

export const FLOWER_WRITEOFF_REASONS = ['Увял', 'Брак', 'Сборка', 'Прочее'] as const
export type FlowerWriteoffReason = (typeof FLOWER_WRITEOFF_REASONS)[number]

/** Prefer a person name for journal «Кто списал»; never show a raw email. */
export function flowerWriteoffAuthorLabel(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return '—'
  if (!raw.includes('@')) {
    const first = raw.split(/\s+/)[0] ?? raw
    // Staff aliases — keep distinct from client holiday names (Анна, Ольга).
    if (first === 'Анна') return 'Катя'
    if (first === 'Ольга') return 'Марина'
    return first || '—'
  }
  const local = raw.slice(0, raw.indexOf('@')).trim().toLowerCase()
  if (local.includes('kat') || local.includes('кат')) return 'Катя'
  if (local.includes('marin') || local.includes('мар')) return 'Марина'
  if (local.includes('anna')) return 'Катя'
  if (local.includes('olga') || local.includes('olg')) return 'Марина'
  if (local.startsWith('owner') || local.includes('цвет')) return 'Катя'
  if (local.startsWith('staff') || local.includes('florist')) return 'Марина'
  const pretty = local.replace(/[._+-]+/g, ' ').trim()
  if (!pretty) return 'Сотрудник'
  return pretty.charAt(0).toUpperCase() + pretty.slice(1).split(/\s+/)[0]!
}

export type FlowerWriteoffInput = {
  itemId: string
  qty: number
  reason: FlowerWriteoffReason
  note: string
  date: string
}

type FlowerConfig = NonNullable<AppV2['flower']>

function textOf(value: unknown, label: string, max = 2000) {
  if (value == null || value === '') return ''
  if (typeof value !== 'string') throw new Error(`${label} должен быть текстом`)
  const text = value.trim()
  if (text.length > max) throw new Error(`${label} не длиннее ${max} символов`)
  return text
}

function relationIds(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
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

function isReason(value: string): value is FlowerWriteoffReason {
  return (FLOWER_WRITEOFF_REASONS as readonly string[]).includes(value)
}

/** Resolve a stored reason choice id or label back to the chip label. */
export function flowerWriteoffReasonLabel(cfg: FlowerConfig, value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) return '—'
  if (isReason(raw)) return raw
  if (raw === cfg.reasonWilted) return 'Увял'
  if (raw === cfg.reasonDefect) return 'Брак'
  if (raw === cfg.reasonDisplay) return 'Сборка'
  if (raw === cfg.reasonOther) return 'Прочее'
  if (raw === 'Витрина') return 'Сборка'
  if (raw.startsWith('Прочее')) return 'Прочее'
  return raw
}

export function flowerWriteoffReasonChoiceId(cfg: FlowerConfig, reason: FlowerWriteoffReason): string {
  switch (reason) {
    case 'Увял': return cfg.reasonWilted
    case 'Брак': return cfg.reasonDefect
    case 'Сборка': return cfg.reasonDisplay
    case 'Прочее': return cfg.reasonOther
  }
}

/** Parse write-off form values (date / item / qty / reason / note). Throws Error with a Russian message. */
export function parseFlowerWriteoff(values: Record<string, AppV2Json>, cfg: FlowerConfig): FlowerWriteoffInput {
  const date = textOf(values[cfg.movementDateFieldId], 'Дата', 80)
  if (!date) throw new Error('Укажите дату списания')
  if (!calendarDay(date)) throw new Error('Укажите дату списания')

  const itemIds = relationIds(values[cfg.movementItemFieldId])
  const itemId = itemIds[0] ?? ''
  if (!itemId) throw new Error('Выберите позицию для списания')

  const qtyRaw = Number(values[cfg.movementQtyFieldId])
  const qty = Math.abs(Math.round(qtyRaw))
  if (!Number.isSafeInteger(qty) || qty < 1 || qty > 1_000_000) {
    throw new Error('Укажите целое количество от 1 до 1 000 000')
  }

  const reasonField = textOf(values[cfg.movementReasonFieldId], 'Причина', 200)
  const reasonRaw = flowerWriteoffReasonLabel(cfg, reasonField)
  if (!isReason(reasonRaw)) throw new Error('Выберите причину списания')
  const note = textOf(values[cfg.movementNoteFieldId], 'Комментарий')
  if (reasonRaw === 'Прочее' && !note) throw new Error('Для «Прочее» укажите комментарий')

  return { itemId, qty, reason: reasonRaw, note, date }
}
