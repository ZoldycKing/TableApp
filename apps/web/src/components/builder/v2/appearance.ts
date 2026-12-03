import type {CSSProperties} from 'react'
import type {AppV2} from '@tableapp/schema/app-v2'

// All primary colors have readable white labels; dark themes use the lighter pair.
export const BUILDER_V2_COLORS = {
  green: ['Зелёный', '#3F6B5C', '#7FAE97'], blue: ['Синий', '#315f91', '#afcbee'],
  indigo: ['Индиго', '#4b5296', '#bfc2ef'], violet: ['Фиолетовый', '#70529a', '#d0bbed'],
  purple: ['Пурпурный', '#854a90', '#e0b6e8'], pink: ['Розовый', '#9a426b', '#f0b5ce'],
  rose: ['Малиновый', '#9e4358', '#f3b4c2'], red: ['Красный', '#a0443a', '#f2b9ae'],
  orange: ['Оранжевый', '#96542e', '#edc1a1'], amber: ['Янтарный', '#855d24', '#e6c58e'],
  yellow: ['Жёлтый', '#76641e', '#e0d28c'], lime: ['Лаймовый', '#5e6d2c', '#c8d897'],
  teal: ['Бирюзовый', '#326e67', '#a8d5cd'], cyan: ['Голубой', '#2c6b7a', '#a6d3e0'],
  gray: ['Графитовый', '#555e59', '#c4ccc6'],
} as const
export const BUILDER_V2_ICONS = [
  ['apps','Обзор'],['home','Главная'],['table','Таблица'],['template','Список'],
  ['folder','Папка'],['calendar','Календарь'],['chart','Диаграмма'],['users','Люди'],
  ['box','Склад'],['clipboard','Задачи'],['wallet','Финансы'],['book','Заметки'],
  ['wrench','Работы'],['heart','Личное'],['star','Избранное'],['action','Действия'],
  ['plus','Добавление'],['settings','Настройки'],
] as const
export type Rgb = readonly [number, number, number]

/** Product default: no client brand override; tokens.css Scatta values apply. */
export const BUILDER_V2_DEFAULT_ACCENT = 'scatta' as const

// Mirror of primitive tokens in docs/brand/tokens.css, used only for the AA math below.
const INK: Rgb = [20, 21, 22]
const WHITE: Rgb = [255, 255, 255]
const PAPER: Rgb = [246, 244, 239]
const SURFACE: Rgb = [238, 235, 228]
const NIGHT_PAGE: Rgb = [22, 23, 26]
const NIGHT_SURFACE: Rgb = [32, 33, 37]
const NIGHT_INK: Rgb = [15, 21, 18]
const TEXT_MIN_CONTRAST = 4.5
const FOCUS_MIN_CONTRAST = 3
const SOFT_MIN_CONTRAST = 1.2
/** Must match `--sc-focus-ring` amounts in docs/brand/tokens.css. */
export const LIGHT_FOCUS_RING_AMOUNT = 0.82
export const DARK_FOCUS_RING_AMOUNT = 0.85

const toRgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const toHex = (color: Rgb) => `#${color.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`
const mix = (from: Rgb, to: Rgb, amount: number) => [0, 1, 2].map(i => from[i]! + (to[i]! - from[i]!) * amount) as unknown as Rgb
const roundRgb = (color: Rgb) => color.map(v => Math.round(v)) as unknown as Rgb

function luminance(color: Rgb) {
  const [r, g, b] = color.map(v => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

export function contrastRatio(a: Rgb, b: Rgb) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light! + 0.05) / (dark! + 0.05)
}

/** CIE76 ΔE — enough to assert two brand fills stay visually distinct. */
export function deltaE76(a: Rgb, b: Rgb) {
  const toLab = (color: Rgb) => {
    const lin = color.map(v => {
      const s = v / 255
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
    })
    const x = (lin[0]! * 0.4124564 + lin[1]! * 0.3575761 + lin[2]! * 0.1804375) / 0.95047
    const y = (lin[0]! * 0.2126729 + lin[1]! * 0.7151522 + lin[2]! * 0.072175)
    const z = (lin[0]! * 0.0193339 + lin[1]! * 0.119192 + lin[2]! * 0.9503041) / 1.08883
    const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (841 / 108) * t + 4 / 29)
    const fx = f(x), fy = f(y), fz = f(z)
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)] as const
  }
  const [l1, a1, b1] = toLab(a)
  const [l2, a2, b2] = toLab(b)
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2)
}

function labelOn(fill: Rgb, options: readonly Rgb[]) {
  return options.reduce((best, option) => (contrastRatio(fill, option) > contrastRatio(fill, best) ? option : best))
}

function rgbToHsl(color: Rgb): [number, number, number] {
  const r = color[0]! / 255, g = color[1]! / 255, b = color[2]! / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h = 0
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
  else if (max === g) h = ((b - r) / d + 2) / 6
  else h = ((r - g) / d + 4) / 6
  return [h, s, l]
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) {
    const v = l * 255
    return [v, v, v] as unknown as Rgb
  }
  const hue = (p: number, q: number, t: number) => {
    let tt = t
    if (tt < 0) tt += 1
    if (tt > 1) tt -= 1
    if (tt < 1 / 6) return p + (q - p) * 6 * tt
    if (tt < 1 / 2) return q
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6
    return p
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255] as unknown as Rgb
}

/**
 * Keeps hue/saturation; binary-searches HSL lightness until `min` contrast holds on every
 * surface. Lightens toward white or darkens toward black — never mixes to a fixed gray.
 */
function meetContrastByLightness(color: Rgb, against: readonly Rgb[], min: number, direction: 'lighter' | 'darker') {
  const start = roundRgb(color)
  if (against.every(surface => contrastRatio(start, surface) >= min)) return start
  const [h, s, l] = rgbToHsl(color)
  let lo = direction === 'lighter' ? l : 0
  let hi = direction === 'lighter' ? 1 : l
  let best = direction === 'lighter' ? WHITE : INK
  for (let step = 0; step < 24; step++) {
    const mid = (lo + hi) / 2
    const candidate = roundRgb(hslToRgb(h, s, mid))
    if (against.every(surface => contrastRatio(candidate, surface) >= min)) {
      best = candidate
      if (direction === 'lighter') hi = mid
      else lo = mid
    } else if (direction === 'lighter') {
      lo = mid
    } else {
      hi = mid
    }
  }
  return best
}

/** Moves a color toward `toward` until it meets `min` against every surface in `against`. */
function ensureContrast(color: Rgb, toward: Rgb, against: readonly Rgb[], min = TEXT_MIN_CONTRAST) {
  for (let step = 0; step <= 50; step++) {
    const candidate = mix(color, toward, step / 50).map(v => Math.round(v)) as unknown as Rgb
    if (against.every(surface => contrastRatio(candidate, surface) >= min)) return candidate
  }
  return toward
}

/**
 * Dark-theme button fill from the primary brand color (not a separate pastel night pair).
 * Keep the brand as-is when it already clears UI contrast (≥3:1) and an AA label exists;
 * otherwise raise HSL lightness just enough — hue stays, yellows stay gold.
 */
function nightBrandFill(brand: Rgb) {
  const labels = [NIGHT_INK, WHITE] as const
  const ok = (fill: Rgb) =>
    contrastRatio(fill, NIGHT_PAGE) >= FOCUS_MIN_CONTRAST
    && contrastRatio(fill, labelOn(fill, labels)) >= TEXT_MIN_CONTRAST
  const start = roundRgb(brand)
  if (ok(start)) return start
  const [h, s, l] = rgbToHsl(brand)
  let lo = l, hi = 1, best = WHITE
  for (let step = 0; step < 24; step++) {
    const mid = (lo + hi) / 2
    const candidate = roundRgb(hslToRgb(h, s, mid))
    if (ok(candidate)) {
      best = candidate
      hi = mid
    } else {
      lo = mid
    }
  }
  return best
}

/** Effective focus-ring color: `color-mix(focus amount%, transparent)` over the page. */
export function focusRingColor(focus: Rgb, page: Rgb, amount: number) {
  return roundRgb(mix(page, focus, amount))
}

/**
 * Focus token strong enough that the translucent ring still clears ≥3:1 on the page.
 * Solid focus alone at 3:1 disappears once mixed into transparent at the CSS amount.
 */
function brandFocusForRing(brand: Rgb, page: Rgb, amount: number, direction: 'lighter' | 'darker') {
  // Ring target stays ≥3:1 (UI); on dark pages aim a bit higher so 85%-mix rings read clearly.
  const ringMin = direction === 'lighter' ? 4.5 : FOCUS_MIN_CONTRAST
  const ok = (focus: Rgb) =>
    contrastRatio(focus, page) >= FOCUS_MIN_CONTRAST
    && contrastRatio(focusRingColor(focus, page, amount), page) >= ringMin
  const start = roundRgb(brand)
  if (ok(start)) return start
  const [h, s, l] = rgbToHsl(brand)
  let lo = direction === 'lighter' ? l : 0
  let hi = direction === 'lighter' ? 1 : l
  let best = direction === 'lighter' ? WHITE : INK
  for (let step = 0; step < 24; step++) {
    const mid = (lo + hi) / 2
    const candidate = roundRgb(hslToRgb(h, s, mid))
    if (ok(candidate)) {
      best = candidate
      if (direction === 'lighter') hi = mid
      else lo = mid
    } else if (direction === 'lighter') {
      lo = mid
    } else {
      hi = mid
    }
  }
  return best
}

/**
 * Soft badge fill: keep a brand tint, but darken toward the page so the shared
 * `--sc-brand-night-text` stays clearly AA (≥4.5) on the badge — not barely.
 */
function nightBrandSoft(fill: Rgb, text: Rgb) {
  const base = softTint(fill, NIGHT_SURFACE, NIGHT_PAGE, 0.28, WHITE)
  let best = base
  for (let amount = 0; amount <= 0.95; amount += 0.04) {
    const candidate = roundRgb(mix(base, NIGHT_PAGE, amount))
    if (contrastRatio(candidate, NIGHT_PAGE) < SOFT_MIN_CONTRAST) break
    if (contrastRatio(text, candidate) >= TEXT_MIN_CONTRAST) best = candidate
  }
  return best
}

function softTint(fill: Rgb, base: Rgb, page: Rgb, startAmount: number, darkToward: Rgb) {
  const round = (color: Rgb) => color.map(v => Math.round(v)) as unknown as Rgb
  for (let amount = startAmount; amount <= 0.55; amount += 0.05) {
    const soft = round(mix(base, fill, amount))
    if (contrastRatio(soft, page) >= SOFT_MIN_CONTRAST) return soft
  }
  // Very light fills barely tint white/paper — fall back to a darkened fill so the badge stays visible.
  const tint = ensureContrast(fill, darkToward, [page], FOCUS_MIN_CONTRAST)
  for (let amount = 0.12; amount <= 0.4; amount += 0.04) {
    const soft = round(mix(page, tint, amount))
    if (contrastRatio(soft, page) >= SOFT_MIN_CONTRAST) return soft
  }
  return round(mix(page, tint, 0.22))
}

/**
 * Client brand contract. `light` is the single brand input the client picked.
 * Dark roles are derived from that same color (kept when ≥3:1 on the night page;
 * otherwise lightness is raised just to the threshold so hues stay distinct).
 * The optional second argument is ignored — kept so call sites stay stable.
 */
export function builderV2BrandVars(light: Rgb, _night: Rgb = light): Record<string, string> {
  const soft = softTint(light, WHITE, PAPER, 0.1, INK)
  // Badge + link share --sc-brand-text: must clear soft, paper and surface at AA.
  const brandText = meetContrastByLightness(light, [soft, PAPER, SURFACE], TEXT_MIN_CONTRAST, 'darker')
  const onBrand = labelOn(light, [WHITE, INK])
  const focus = brandFocusForRing(light, PAPER, LIGHT_FOCUS_RING_AMOUNT, 'darker')

  const nightFill = nightBrandFill(light)
  // Link/badge share one text token: clear page/surface, darken soft for headroom, then
  // lift text past the bare 4.5 floor on soft so the badge isn't “barely AA”.
  let nightText = meetContrastByLightness(light, [NIGHT_PAGE, NIGHT_SURFACE], TEXT_MIN_CONTRAST, 'lighter')
  const nightSoft = nightBrandSoft(nightFill, nightText)
  nightText = meetContrastByLightness(nightText, [nightSoft], 5.5, 'lighter')
  nightText = meetContrastByLightness(nightText, [nightSoft, NIGHT_PAGE, NIGHT_SURFACE], TEXT_MIN_CONTRAST, 'lighter')
  const onNight = labelOn(nightFill, [NIGHT_INK, WHITE])
  const nightFocus = brandFocusForRing(light, NIGHT_PAGE, DARK_FOCUS_RING_AMOUNT, 'lighter')

  return {
    '--sc-brand': toHex(light),
    '--sc-brand-hover': toHex(mix(light, INK, 0.25)),
    '--sc-brand-soft': toHex(soft),
    '--sc-brand-text': toHex(brandText),
    '--sc-brand-focus': toHex(focus),
    '--sc-on-brand': toHex(onBrand),
    '--sc-brand-night': toHex(nightFill),
    '--sc-brand-night-hover': toHex(mix(nightFill, WHITE, 0.18)),
    '--sc-brand-night-pressed': toHex(mix(nightFill, NIGHT_PAGE, 0.2)),
    '--sc-brand-night-soft': toHex(nightSoft),
    '--sc-brand-night-text': toHex(nightText),
    '--sc-brand-night-focus': toHex(nightFocus),
    '--sc-on-brand-night': toHex(onNight),
  }
}

export function builderV2AccentBrandVars(accent: keyof typeof BUILDER_V2_COLORS): Record<string, string> {
  const [, light] = BUILDER_V2_COLORS[accent]
  return builderV2BrandVars(toRgb(light))
}

/** Preview colors for /design-kit: the Scatta default and palette entries, plus two extremes. */
export function builderV2BrandKitSamples(): { label: string; vars: Record<string, string> }[] {
  return [
    { label: 'Scatta (по умолчанию)', vars: {} },
    { label: 'Зелёный', vars: builderV2AccentBrandVars('green') },
    { label: 'Жёлтый', vars: builderV2AccentBrandVars('yellow') },
    { label: 'Очень светлый жёлтый', vars: builderV2BrandVars([255, 241, 168]) },
    { label: 'Очень тёмный', vars: builderV2BrandVars([11, 15, 26]) },
  ]
}

export function builderV2ThemeStyle(theme: AppV2['theme'], appearance?: AppV2['appearance']): CSSProperties {
  const accent = theme.accent
  const color = accent !== BUILDER_V2_DEFAULT_ACCENT ? BUILDER_V2_COLORS[accent as keyof typeof BUILDER_V2_COLORS] : undefined
  return {
    ...(color ? builderV2AccentBrandVars(accent as keyof typeof BUILDER_V2_COLORS) : {}),
    /** @deprecated Read `--sc-brand` and the `--sc-accent*` roles. Kept for the transition period. */
    ...(color ? { '--v2-brand': color[1] } : {}),
    ...(appearance?.density === 'compact' ? { '--v2-row-padding': '8px 12px', '--v2-list-gap': '8px' } : {}),
    ...(appearance?.corners === 'subtle' ? { '--v2-frame-radius': '8px', '--v2-card-radius': '4px', '--v2-control-radius': '4px' } : {}),
  } as CSSProperties
}
export function builderV2Menu(app:AppV2) {
  const calendar = app.booking && app.screens.find(screen => screen.id === app.booking!.listScreenId && screen.navigation)
  const unified = calendar?.rootIds.some(id => app.nodes.some(node => node.id === id && (node.type === 'team_calendar' || node.type === 'collection' && node.layout === 'calendar')))
  const flowerClient = new Set([app.flower?.storefrontScreenId, app.flower?.checkoutScreenId, app.flower?.orderSuccessScreenId].filter(Boolean))
  return app.screens.filter(screen=>screen.navigation&&!screen.contextTableId&&!(unified && screen.id === app.booking?.setupScreenId)&&!flowerClient.has(screen.id))
}

/** Public flower storefront / checkout / success — client chrome, no owner sidebar. */
export function builderV2FlowerClientSurface(app: Pick<AppV2, 'flower'>, screenId: string) {
  const flower = app.flower
  if (!flower) return false
  return screenId === flower.storefrontScreenId
    || screenId === flower.checkoutScreenId
    || screenId === flower.orderSuccessScreenId
}
export function builderV2MenuLabel(screen:AppV2['screens'][number], app?: Pick<AppV2, 'inventory'|'booking'|'support'|'flower'>, opts?: { phone?: boolean }) {
  if (app?.inventory?.movementsScreenId === screen.id) return 'История склада'
  if (app?.booking?.listScreenId === screen.id && (!screen.menuLabel?.trim() || screen.menuLabel === 'Записи')) return 'Расписание'
  // Old flower apps may still say «Касса» — keep the route/id, rename the label.
  if (app?.flower?.kassaScreenId === screen.id) return 'Продажа в зале'
  const label = screen.menuLabel?.trim()||screen.name
  if (opts?.phone && app?.support && label === 'Кабинет клиента') return 'Кабинет'
  return label
}
