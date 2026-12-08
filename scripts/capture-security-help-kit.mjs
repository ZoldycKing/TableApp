/**
 * Скрины и self-check для /security + /help (аудит T-23).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/security-help-kit')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/workspace.txt', 'utf8')).trim()

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [] }

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `security-help-${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  if (theme === 'dark') {
    await page.addInitScript(() => {
      document.documentElement.setAttribute('data-theme', 'light')
    })
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function measure(page, route) {
  return page.evaluate((pathName) => {
    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"], input[type="checkbox"]')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const badDates = [...document.body.innerText.matchAll(/\b\d{1,2}\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)/gi)]
    const dialog = document.querySelector('dialog')
    return {
      path: pathName,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      natives,
      wraps,
      dates: dates.slice(0, 8),
      badDates: badDates.length,
      nativeDialog: Boolean(dialog),
      empty: Boolean(document.querySelector('[class*="empty"]')),
      theme: document.documentElement.getAttribute('data-theme') || 'light',
    }
  }, route)
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/security`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Безопасность' }).waitFor()
    const metrics = await measure(page, '/security')
    report.checks[`security-${viewport.name}`] = metrics
    if (metrics.natives) fail(`security-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`security-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (metrics.badDates) fail(`security-${viewport.name}-dates`, 'non DD.MM.YYYY dates found')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `security-${viewport.name}`)
  })

  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/help`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Помощь' }).waitFor()
    const metrics = await measure(page, '/help')
    report.checks[`help-${viewport.name}`] = metrics
    if (metrics.natives) fail(`help-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`help-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `help-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/security`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  report.checks['security-dark-1440'] = await measure(page, '/security')
  await shot(page, 'security-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/help`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  report.checks['help-dark-1440'] = await measure(page, '/help')
  await shot(page, 'help-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/security`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await page.evaluate(() => {
    const text = document.body.innerText
    const cards = document.querySelectorAll('[class*="securityCard"], [class*="securityEmptyCard"]').length
    const emptyCard = document.querySelector('[class*="securityEmptyCard"]')
    const emptyInner = emptyCard?.querySelector('[class*="empty"]')
    const emptyBox = emptyCard?.getBoundingClientRect()
    const emptyInnerBox = emptyInner?.getBoundingClientRect()
    const revoke = [...document.querySelectorAll('button')].find(el => /Выйти на других устройствах/.test(el.textContent || ''))
    return {
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      subtitle: /Где открыт вход, что происходило/.test(text),
      unknown: /Неизвестное устройство|адрес неизвестен/.test(text),
      activeSince: /активен с \d{2}\.\d{2}\.\d{4}/.test(text),
      logMeta: /Последние 30 событий/.test(text),
      totpMeta: /Код из приложения-аутентификатора при входе в пространство/.test(text),
      cards,
      emptyCentered: Boolean(
        emptyBox && emptyInnerBox
        && Math.abs((emptyInnerBox.left + emptyInnerBox.right) / 2 - (emptyBox.left + emptyBox.right) / 2) < 24
      ),
      revokeInCard: Boolean(revoke?.closest('[class*="securityCard"]')),
      revokeNowrap: revoke ? getComputedStyle(revoke).whiteSpace === 'nowrap' : true,
      nativeDialog: Boolean(document.querySelector('dialog')),
    }
  })
  report.checks['security-1440-detail'] = detail
  if (detail.h1 !== 'Безопасность') fail('security-h1', detail.h1)
  if (detail.subtitle) fail('security-sub', 'page subtitle still present')
  if (detail.unknown) fail('security-unknown', 'alarming unknown device/address copy')
  if (!detail.activeSince) fail('security-active', 'активен с DATE missing')
  if (!detail.logMeta) fail('security-log-meta', 'short log meta missing')
  if (!detail.totpMeta) fail('security-totp-meta', 'short 2FA meta missing')
  if (detail.cards < 3) fail('security-cards', `expected ≥3 section cards, got ${detail.cards}`)
  if (!detail.emptyCentered) fail('security-empty-center', 'log EmptyState not centered')
  if (!detail.revokeInCard) fail('security-revoke', 'revoke link not in devices card')
  if (!detail.revokeNowrap) fail('security-revoke-wrap', 'revoke link wraps')
  if (detail.nativeDialog) fail('security-dialog', 'native <dialog> still present')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'light', async (page) => {
  await page.goto(`${BASE}/security`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const mobile = await page.evaluate(() => {
    const title = document.getElementById('security-devices')
    const revoke = [...document.querySelectorAll('button')].find(el => /Выйти на других устройствах/.test(el.textContent || ''))
    if (!title || !revoke) return { ok: false }
    const t = title.getBoundingClientRect()
    const r = revoke.getBoundingClientRect()
    return {
      ok: true,
      overlap: !(r.top >= t.bottom - 2 || r.left >= t.right - 2),
      titleBottom: Math.round(t.bottom),
      revokeTop: Math.round(r.top),
    }
  })
  report.checks['security-390-revoke'] = mobile
  if (mobile.ok && mobile.overlap) fail('security-390-overlap', JSON.stringify(mobile))
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/help`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await page.evaluate(() => {
    const search = document.querySelector('[role="searchbox"], input[type="search"]')
    const nav = document.querySelector('nav[aria-label="Инструкции"]')
    const article = document.querySelector('article')
    const overview = [...document.querySelectorAll('a,button')].find(el => /К обзору пространства/.test(el.textContent || ''))
    const searchLabel = [...document.querySelectorAll('label')].some(el => {
      if (el.textContent?.trim() !== 'Найти ответ') return false
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      return style.position !== 'absolute' && box.height > 2 && box.width > 2
    })
    const action = article?.querySelector('a[class*="helpActionLink"], a[class*="textLink"]')
    const nums = [...document.querySelectorAll('[class*="helpStepNum"]')].slice(0, 3).map(el => {
      const text = el.nextElementSibling
      const n = el.getBoundingClientRect()
      const t = text?.getBoundingClientRect()
      return {
        numMid: Math.round((n.top + n.bottom) / 2),
        textTop: t ? Math.round(t.top) : null,
        textFirstMid: t ? Math.round(t.top + 10.5) : null,
        round: getComputedStyle(el).borderRadius,
      }
    })
    return {
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      subtitle: /Короткие инструкции по вашим задачам/.test(document.body.innerText),
      hasSearch: Boolean(search),
      searchIcon: Boolean(document.querySelector('[class*="helpSearchIcon"]')),
      searchLabelVisible: searchLabel,
      hasNav: Boolean(nav),
      hasArticle: Boolean(article),
      overview: Boolean(overview),
      actionArrow: Boolean(action?.querySelector('svg')),
      nums,
    }
  })
  report.checks['help-1440-detail'] = detail
  if (detail.h1 !== 'Помощь') fail('help-h1', detail.h1)
  if (detail.subtitle) fail('help-sub', 'page subtitle still present')
  if (!detail.hasSearch) fail('help-search', 'search field missing')
  if (!detail.searchIcon) fail('help-search-icon', 'search icon missing')
  if (detail.searchLabelVisible) fail('help-search-label', 'visible search label still shown')
  if (!detail.hasNav) fail('help-nav', 'instructions nav missing')
  if (!detail.hasArticle) fail('help-article', 'article missing')
  if (detail.overview) fail('help-overview', 'overview button should be gone')
  if (!detail.actionArrow) fail('help-action-arrow', 'article action missing arrow')
})

await browser.close()

report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'security-help-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
