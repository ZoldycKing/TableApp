/**
 * Route manifest for the Scatta UI audit.
 * 9 base starters + flower (cvety). Shot harnesses + runtime fixtures + marketing previews.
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
  { area: 'template-service', id: 'service-client-empty', path: '/service-shot?view=client-empty&scheme=light', states: ['empty'], client: true },
  { area: 'template-prokat', id: 'prokat-owner', path: '/prokat-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-prokat', id: 'prokat-client', path: '/prokat-shot?view=client&scheme=light', states: ['filled'], client: true },
  { area: 'template-support', id: 'support-owner', path: '/support-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-support', id: 'support-client', path: '/support-shot?view=client&scheme=light', states: ['filled'], client: true },
  { area: 'template-support', id: 'support-client-preview', path: '/support-shot?view=client-preview&scheme=light', states: ['filled'] },
  { area: 'template-dispatch', id: 'dispatch-owner', path: '/dispatch-shot?view=owner&scheme=light', states: ['filled'] },
  { area: 'template-projects', id: 'projects-owner', path: '/projects-shot?view=owner&scheme=light', states: ['filled'] },
]

/** Marketing template previews for every base template + flower. */
export const TEMPLATE_PREVIEW_ROUTES = [...BASE_TEMPLATES, FLOWER_TEMPLATE].map(id => ({
  area: `preview-${id}`,
  id: `preview-${id}`,
  path: `/templates?preview=${encodeURIComponent(id)}`,
  auth: 'none',
  states: ['filled'],
}))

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
 * `resolve(fixture)` may return page descriptors with absolute urls/cookies.
 */
export const RUNTIME_TARGETS = [
  {
    area: 'template-flower',
    templateId: FLOWER_TEMPLATE,
    fixture: process.env.FLOWER_FIXTURE || '/tmp/flower-pr6.json',
    resolve(fixture) {
      const pages = []
      const owner = fixture.ownerCookie
      for (const [id, key] of [
        ['flower-today', 'todayUrl'],
        ['flower-orders', 'ordersUrl'],
        ['flower-delivery', 'deliveryUrl'],
        ['flower-home', 'homeUrl'],
      ]) {
        if (fixture[key]) pages.push({ id, url: fixture[key], cookie: owner, client: false, auth: 'owner' })
      }
      return pages
    },
  },
  {
    area: 'template-flower-account',
    templateId: FLOWER_TEMPLATE,
    fixture: process.env.FLOWER_ACCOUNT_FIXTURE || '/tmp/flower-account.json',
    resolve(fixture) {
      const pages = []
      if (fixture.storefrontUrl) pages.push({ id: 'flower-storefront', url: fixture.storefrontUrl, auth: 'none', client: false })
      if (fixture.accountOrdersUrl) pages.push({ id: 'flower-client-orders', url: fixture.accountOrdersUrl, cookie: fixture.clientCookie, auth: 'client', client: true })
      if (fixture.accountDatesUrl) pages.push({ id: 'flower-client-dates', url: fixture.accountDatesUrl, cookie: fixture.clientCookie, auth: 'client', client: true })
      if (fixture.accountProfileUrl) pages.push({ id: 'flower-client-profile', url: fixture.accountProfileUrl, cookie: fixture.clientCookie, auth: 'client', client: true })
      return pages
    },
  },
  {
    area: 'template-flower-catalog',
    templateId: FLOWER_TEMPLATE,
    fixture: process.env.FLOWER_CATALOG_FIXTURE || '/tmp/flower-catalog.json',
    resolve(fixture) {
      const pages = []
      const owner = fixture.ownerCookie
      for (const [id, key] of [
        ['flower-catalog', 'catalogUrl'],
        ['flower-kassa', 'kassaUrl'],
        ['flower-checkout', 'checkoutUrl'],
      ]) {
        if (fixture[key]) pages.push({ id, url: fixture[key], cookie: owner, auth: 'owner', client: false })
      }
      return pages
    },
  },
  {
    area: 'template-prokat-runtime',
    templateId: 'prokat',
    fixture: process.env.PROKAT_FIXTURE || '/tmp/prokat-runtime.json',
    resolve(fixture) {
      const urls = fixture.urls || {}
      const cookies = fixture.cookies || {}
      const pages = []
      if (urls.staffDashboard) pages.push({ id: 'prokat-dashboard', url: urls.staffDashboard, cookie: cookies.ownerStaff || cookies.staff, auth: 'owner', client: false })
      if (urls.staffBookings) pages.push({ id: 'prokat-bookings', url: urls.staffBookings, cookie: cookies.ownerStaff || cookies.staff, auth: 'owner', client: false })
      if (urls.staffTimeline) pages.push({ id: 'prokat-timeline', url: urls.staffTimeline, cookie: cookies.ownerStaff || cookies.staff, auth: 'owner', client: false })
      if (urls.clientList) pages.push({ id: 'prokat-client-list', url: urls.clientList, cookie: cookies.client, auth: 'client', client: true })
      if (urls.clientCatalog) pages.push({ id: 'prokat-catalog', url: urls.clientCatalog, cookie: cookies.client, auth: 'client', client: true })
      if (urls.clientBooking) pages.push({ id: 'prokat-client-booking', url: urls.clientBooking, cookie: cookies.client, auth: 'client', client: true })
      return pages
    },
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
