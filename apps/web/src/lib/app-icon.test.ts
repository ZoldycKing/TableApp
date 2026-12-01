import { describe, expect, it } from 'vitest'
import { APP_MARK_KEYS, APP_MARK_LETTER } from '@tableapp/schema/app-marks'
import { BUILDER_V2_COLORS, builderV2BrandVars, contrastRatio, type Rgb } from '@/components/builder/v2/appearance'
import { firstLetter, pickAppIcon, resolveAppMark } from './app-icon'

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function token(vars: Record<string, string>, key: string): Rgb {
  const value = vars[key]
  if (!value) throw new Error(`no token ${key}`)
  return hexToRgb(value)
}

describe('pickAppIcon', () => {
  it.each([
    ['Магазин цветов', 'flowers'],
    ['Барбершоп Борис', 'barber'],
    ['Стоматология', 'dental'],
    ['Салон красоты «Лиана»', 'salon'],
    ['Фитнес-клуб', 'fitness'],
    ['Кофейня', 'cafe'],
    ['Склад запчастей', 'warehouse'],
    ['Доставка заказов', 'delivery'],
    ['Клиенты', 'clients'],
    ['Запись на приём', 'calendar'],
    ['Финансы семьи', 'finance'],
    ['Недвижимость', 'realestate'],
    ['Курсы английского', 'education'],
    ['Животные приюта', 'animals'],
    ['Документы', 'documents'],
    ['Производственный цех', 'factory'],
    ['Gym', 'fitness'],
    ['Clinic', 'medical'],
  ])('подбирает значок по названию: %s', (name, mark) => {
    expect(pickAppIcon({ name })).toBe(mark)
  })

  it('шаблон таблицы важнее слов в названии', () => {
    expect(pickAppIcon({ name: 'Кафе', templateId: 'salon' })).toBe('salon')
    expect(pickAppIcon({ name: 'Что угодно', templateId: 'sklad' })).toBe('warehouse')
  })

  it('неизвестный шаблон падает на ключевые слова', () => {
    expect(pickAppIcon({ name: 'Фитнес', templateId: 'unknown' })).toBe('fitness')
    expect(pickAppIcon({ name: 'Фитнес', templateId: null })).toBe('fitness')
  })

  it('без совпадений и без шаблона ставит первую букву', () => {
    expect(pickAppIcon({ name: 'Ромашка и Петя' })).toBe(APP_MARK_LETTER)
    expect(pickAppIcon({ name: '   ' })).toBe(APP_MARK_LETTER)
  })

  it('возвращает только известные ключи', () => {
    const known = new Set<string>([...APP_MARK_KEYS, APP_MARK_LETTER])
    for (const name of ['Кафе', 'Авто', 'Таблица', 'Random', 'Zzz']) {
      expect(known.has(pickAppIcon({ name }))).toBe(true)
    }
  })
})

describe('resolveAppMark', () => {
  const input = { name: 'Фитнес' }

  it('сохранённый знак побеждает автоподбор', () => {
    expect(resolveAppMark('cafe', input)).toBe('cafe')
    expect(resolveAppMark(APP_MARK_LETTER, input)).toBe(APP_MARK_LETTER)
  })

  it('пустой или неизвестный ключ даёт автоподбор', () => {
    expect(resolveAppMark(undefined, input)).toBe('fitness')
    expect(resolveAppMark(null, input)).toBe('fitness')
    expect(resolveAppMark('not-a-mark', input)).toBe('fitness')
  })
})

describe('firstLetter', () => {
  it('берёт первый символ в верхнем регистре', () => {
    expect(firstLetter('ёлка')).toBe('Ё')
    expect(firstLetter('  alpha')).toBe('A')
    expect(firstLetter('')).toBe('•')
  })
})

function mixRgb(from: Rgb, to: Rgb, amount: number): Rgb {
  return [
    Math.round(from[0]! + (to[0]! - from[0]!) * amount),
    Math.round(from[1]! + (to[1]! - from[1]!) * amount),
    Math.round(from[2]! + (to[2]! - from[2]!) * amount),
  ]
}

describe('contrast of the tile glyph on the tile tint', () => {
  it.each(Object.entries(BUILDER_V2_COLORS))('%s: знак ≥ 3:1 на подложке, светлая и ночная тема', (_key, [, light]) => {
    const vars = builderV2BrandVars(hexToRgb(light))
    const soft = token(vars, '--sc-brand-soft')
    const text = token(vars, '--sc-brand-text')
    const nightSoft = token(vars, '--sc-brand-night-soft')
    const nightText = token(vars, '--sc-brand-night-text')
    expect(contrastRatio(text, soft)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(nightText, nightSoft)).toBeGreaterThanOrEqual(3)
    // dark AppIcon осветляет знак color-mix(text 58%, white) — контраст к плашке тоже ≥3.
    expect(contrastRatio(mixRgb(nightText, [255, 255, 255], 0.42), nightSoft)).toBeGreaterThanOrEqual(3)
  })

  it('Scatta night-токены: знак и осветлённый знак ≥ 3:1 на night-soft', () => {
    // docs/brand/tokens.css: --sc-p-blue-900 / --sc-p-blue-300
    const soft: Rgb = [26, 39, 68]
    const text: Rgb = [157, 184, 244]
    expect(contrastRatio(text, soft)).toBeGreaterThanOrEqual(3)
    expect(contrastRatio(mixRgb(text, [255, 255, 255], 0.42), soft)).toBeGreaterThanOrEqual(3)
  })
})
