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
const NIGHT_PAGE: Rgb = [12, 12, 13]
const NIGHT_SURFACE: Rgb = [21, 21, 23]
const NIGHT_INK: Rgb = [15, 21, 18]
const TEXT_MIN_CONTRAST = 4.5
const FOCUS_MIN_CONTRAST = 3
const SOFT_MIN_CONTRAST = 1.2

const toRgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb
const toHex = (color: Rgb) => `#${color.map(v => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`
const mix = (from: Rgb, to: Rgb, amount: number) => [0, 1, 2].map(i => from[i]! + (to[i]! - from[i]!) * amount) as unknown as Rgb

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

function labelOn(fill: Rgb, options: readonly Rgb[]) {
  return options.reduce((best, option) => (contrastRatio(fill, option) > contrastRatio(fill, best) ? option : best))
}

/** Moves a color toward `toward` until it meets `min` against every surface in `against`. */
function ensureContrast(color: Rgb, toward: Rgb, against: readonly Rgb[], min = TEXT_MIN_CONTRAST) {
  for (let step = 0; step <= 50; step++) {
    const candidate = mix(color, toward, step / 50).map(v => Math.round(v)) as unknown as Rgb
    if (against.every(surface => contrastRatio(candidate, surface) >= min)) return candidate
  }
  return toward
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
 * The client brand contract (docs/design-system.md §1.8). One pair of inputs (light and night)
 * yields every `--sc-brand*` value; components read only the semantic roles on top of them.
 */
export function builderV2BrandVars(light: Rgb, night: Rgb = light): Record<string, string> {
  const soft = softTint(light, WHITE, PAPER, 0.1, INK)
  const brandText = ensureContrast(light, INK, [soft, PAPER, SURFACE])
  const onBrand = labelOn(light, [WHITE, INK])
  const focus = ensureContrast(light, INK, [PAPER], FOCUS_MIN_CONTRAST)

  // Dark fill must read as a primary button on the night page (≥4.5) with a ≥4.5 label.
  // A 3:1 gray fill passes UI chrome rules but looks disabled; light brands already clear 4.5.
  // Round to the stored 8-bit hex before checking, so AA still holds after toHex.
  let nightFill = night
  for (let step = 0; step <= 50; step++) {
    const candidate = mix(night, WHITE, step / 50).map(v => Math.round(v)) as unknown as Rgb
    const label = labelOn(candidate, [NIGHT_INK, WHITE])
    if (contrastRatio(candidate, NIGHT_PAGE) >= TEXT_MIN_CONTRAST && contrastRatio(candidate, label) >= TEXT_MIN_CONTRAST) {
      nightFill = candidate
      break
    }
  }
  const nightSoft = softTint(nightFill, NIGHT_SURFACE, NIGHT_PAGE, 0.28, WHITE)
  const nightText = ensureContrast(nightFill, WHITE, [nightSoft, NIGHT_PAGE, NIGHT_SURFACE])
  const onNight = labelOn(nightFill, [NIGHT_INK, WHITE])
  const nightFocus = ensureContrast(nightFill, WHITE, [NIGHT_PAGE], FOCUS_MIN_CONTRAST)

  return {
    '--sc-brand': toHex(light),
    '--sc-brand-hover': toHex(mix(light, INK, 0.25)),
    '--sc-brand-soft': toHex(soft),
    '--sc-brand-text': toHex(brandText),
    '--sc-brand-focus': toHex(focus),
    '--sc-on-brand': toHex(onBrand),
    '--sc-brand-night': toHex(nightFill),
    '--sc-brand-night-hover': toHex(mix(nightFill, WHITE, 0.25)),
    '--sc-brand-night-pressed': toHex(mix(nightFill, NIGHT_PAGE, 0.2)),
    '--sc-brand-night-soft': toHex(nightSoft),
    '--sc-brand-night-text': toHex(nightText),
    '--sc-brand-night-focus': toHex(nightFocus),
    '--sc-on-brand-night': toHex(onNight),
  }
}

export function builderV2AccentBrandVars(accent: keyof typeof BUILDER_V2_COLORS): Record<string, string> {
  const [, light, dark] = BUILDER_V2_COLORS[accent]
  return builderV2BrandVars(toRgb(light), toRgb(dark))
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
  return app.screens.filter(screen=>screen.navigation&&!screen.contextTableId&&!(unified && screen.id === app.booking?.setupScreenId))
}
export function builderV2MenuLabel(screen:AppV2['screens'][number], app?: Pick<AppV2, 'inventory'|'booking'|'support'>, opts?: { phone?: boolean }) {
  if (app?.inventory?.movementsScreenId === screen.id) return 'История склада'
  if (app?.booking?.listScreenId === screen.id && (!screen.menuLabel?.trim() || screen.menuLabel === 'Записи')) return 'Расписание'
  const label = screen.menuLabel?.trim()||screen.name
  if (opts?.phone && app?.support && label === 'Кабинет клиента') return 'Кабинет'
  return label
}
