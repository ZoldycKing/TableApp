/**
 * Route manifest for the Scatta UI audit.
 * 9 base starters + flower (cvety). Shot harnesses cover dense demo states.
 */
import { readFileSync } from 'node:fs'

export const VIEWPORTS = [
  { id: '390', width: 390, height: 844 },
  { id: '1440', width: 1440, height: 900 },
]

/** Nine public base templates (STARTER client+team minus flower). */
export const BASE_TEMPLATES = [
  'zakazy',
  'salon',
  'service',
  'prokat',
  'zayavki',
  'podderzhka',
  'nedvizhimost',
  'dostavka',
  'sklad',
]

export const FLOWER_TEMPLATE = 'cvety'

/** Demo / shot routes that do not need auth cookies. */
export const SHOT_ROUTES = [
  { area: 'template-service', id: 'service-owner', path: '/service-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-service', id: 'service-client', path: '/service-shot?view=client&scheme=light', states: ['filled'], client: true },
  { area: 'template-prokat', id: 'prokat-owner', path: '/prokat-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-prokat', id: 'prokat-client', path: '/prokat-shot?view=client&scheme=light', states: ['filled'], client: true },
  { area: 'template-support', id: 'support-owner', path: '/support-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-support', id: 'support-client', path: '/support-shot?view=client&scheme=light', states: ['filled'], client: true },
  { area: 'template-dispatch', id: 'dispatch-owner', path: '/dispatch-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-projects', id: 'projects-owner', path: '/projects-shot?view=owner&scheme=light', states: ['filled'] },
]

/**
 * Static product/marketing/auth/workspace routes.
 * `auth` may be 'none' | 'owner' | 'optional'.
 */
export const STATIC_ROUTES = [
  // marketing
  { area: 'marketing', id: 'home', path: '/', auth: 'none' },
  { area: 'marketing', id: 'features', path: '/features', auth: 'none' },
  { area: 'marketing', id: 'how-it-works', path: '/how-it-works', auth: 'none' },
  { area: 'marketing', id: 'pricing', path: '/pricing', auth: 'none' },
  { area: 'marketing', id: 'templates', path: '/templates', auth: 'none' },
  { area: 'marketing', id: 'solutions', path: '/solutions', auth: 'none' },
  { area: 'marketing', id: 'security', path: '/security', auth: 'none' },
  { area: 'marketing', id: 'help', path: '/help', auth: 'none' },
  { area: 'marketing', id: 'legal-terms', path: '/legal/terms', auth: 'none' },
  { area: 'marketing', id: 'legal-privacy', path: '/legal/privacy', auth: 'none' },
  { area: 'marketing', id: 'legal-offer', path: '/legal/offer', auth: 'none' },
  { area: 'marketing', id: '404', path: '/this-route-does-not-exist-audit', auth: 'none' },

  // auth
  { area: 'auth', id: 'login', path: '/login', auth: 'none', states: ['empty', 'validation'] },
  { area: 'auth', id: 'signup', path: '/login?mode=signup', auth: 'none', states: ['empty', 'validation'] },
  { area: 'auth', id: 'reset', path: '/login?mode=reset', auth: 'none', states: ['empty', 'validation'] },

  // workspace shell (owner session)
  { area: 'workspace', id: 'apps', path: '/apps', auth: 'owner' },
  { area: 'workspace', id: 'apps-new', path: '/apps/new', auth: 'owner' },
  { area: 'workspace', id: 'tables', path: '/tables', auth: 'owner' },
  { area: 'workspace', id: 'import', path: '/import', auth: 'owner' },
  { area: 'workspace', id: 'team', path: '/team', auth: 'owner' },
  { area: 'workspace', id: 'usage', path: '/usage', auth: 'owner' },
  { area: 'workspace', id: 'tariffs', path: '/pricing', auth: 'owner' },
  { area: 'workspace', id: 'messages', path: '/messages', auth: 'owner' },
  { area: 'workspace', id: 'setup', path: '/setup', auth: 'owner' },
  { area: 'workspace', id: 'my', path: '/my', auth: 'owner' },
]

/** Builder surfaces — resolved from FLOWER_FIXTURE / BUILDER_APP_ID when present. */
export function builderRoutesFromEnv() {
  const appId = process.env.BUILDER_APP_ID || (() => {
    try {
      const f = JSON.parse(readFileSync(process.env.FLOWER_FIXTURE || '/tmp/flower-pr6.json', 'utf8'))
      return f.appId || null
    } catch {
      return null
    }
  })()
  if (!appId) {
    return [{ area: 'builder', id: 'builder-fixture-missing', skip: true, reason: 'missing BUILDER_APP_ID / flower fixture appId' }]
  }
  const base = `/apps/${encodeURIComponent(appId)}`
  return [
    { area: 'builder', id: 'builder-screens', path: `${base}?tab=screens`, auth: 'owner' },
    { area: 'builder', id: 'builder-forms', path: `${base}?tab=forms`, auth: 'owner' },
    { area: 'builder', id: 'builder-actions', path: `${base}?tab=actions`, auth: 'owner' },
  ]
}

/**
 * Runtime targets resolved at run time from fixture JSON / env.
 * Each entry expands to owner / client / storefront pages when URLs exist.
 */
export const RUNTIME_TARGETS = [
  {
    area: 'template-flower',
    templateId: FLOWER_TEMPLATE,
    fixture: process.env.FLOWER_FIXTURE || '/tmp/flower-pr6.json',
    ownerPages: [
      { id: 'flower-today', urlKey: 'todayUrl' },
      { id: 'flower-orders', urlKey: 'ordersUrl' },
      { id: 'flower-catalog', urlKey: 'catalogUrl' },
      { id: 'flower-clients', urlKey: 'clientsUrl' },
      { id: 'flower-reports', urlKey: 'reportsUrl' },
    ],
    clientPages: [
      { id: 'flower-client-orders', urlKey: 'clientOrdersUrl' },
      { id: 'flower-client-dates', urlKey: 'clientDatesUrl' },
      { id: 'flower-client-profile', urlKey: 'clientProfileUrl' },
    ],
    storefrontPages: [
      { id: 'flower-storefront', urlKey: 'storefrontUrl' },
    ],
  },
  {
    area: 'template-prokat-runtime',
    templateId: 'prokat',
    fixture: process.env.PROKAT_FIXTURE || '/tmp/prokat-runtime.json',
    ownerPages: [{ id: 'prokat-today', urlKey: 'todayUrl' }],
    clientPages: [{ id: 'prokat-client', urlKey: 'clientUrl' }],
    storefrontPages: [{ id: 'prokat-storefront', urlKey: 'storefrontUrl' }],
  },
]

export const OWNER_ONLY_MARKERS = [
  'Конструктор',
  'Страница для клиентов',
  'Кабинет владельца',
]

export const PRIMARY_BLUE_RE = /rgb\(\s*38\s*,\s*109\s*,\s*240\s*\)|#266[Dd][Ff]0/

/** Russian count smells that skip pluralization helpers. */
export const BAD_RU_COUNT_RES = [
  /\b1\s+заказов\b/i,
  /\b2\s+дн\b/i,
  /\b([2-4])\s+заказ\b/i,
  /\b1\s+дней\b/i,
  /\b([5-9]|\d{2,})\s+день\b/i,
  /\b2\s+часов\b/i,
  /\b1\s+записей\b/i,
]
