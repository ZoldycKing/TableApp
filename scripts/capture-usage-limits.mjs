/**
 * Скрины и self-check для компактных лимитов /usage.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/usage-limits-compact')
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
  await copyFile(file, path.join(ART, `usage-limits-${name}.png`))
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

async function measure(page) {
  return page.evaluate(() => {
    const h1 = document.querySelector('h1')
    const subtitle = h1?.parentElement?.querySelector('p')
    const natives = [...document.querySelectorAll('select, input[type="checkbox"], input[type="date"], progress')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const bars = [...document.querySelectorAll('[role="progressbar"]')]
    const fills = bars.map(bar => {
      const fill = bar.querySelector('[class*="limitBarFill"]')
      return {
        label: bar.getAttribute('aria-label'),
        now: bar.getAttribute('aria-valuenow'),
        max: bar.getAttribute('aria-valuemax'),
        width: fill ? fill.style.width : null,
        height: Math.round(bar.getBoundingClientRect().height),
        barWidth: Math.round(bar.getBoundingClientRect().width),
      }
    })
    const users = /Пользователи приложений/.test(document.body.innerText)
    const pctCol = [...document.body.innerText.matchAll(/\b\d{1,3}%\b/g)].length
    const freeLines = [...document.body.innerText.matchAll(/свободно [^\n]+/g)].map(m => m[0])
    const nextFit = /Одна команда/.test(document.body.innerText)
    const priceHint = /оплата скоро/.test(document.body.innerText)
    const oldPrice = /цена ориентировочная/.test(document.body.innerText)
    const serviceFoot = /Служебные записи в лимит не входят/.test(document.body.innerText)
    const longFoot = /журнал изменений/.test(document.body.innerText)
    const pageSub = /Сколько занимает/.test(document.body.innerText)
    return {
      h1: h1?.textContent?.trim() || '',
      subtitle: subtitle?.textContent?.trim() || '',
      natives,
      wraps,
      bars: fills,
      users,
      pctCol,
      freeLines: freeLines.slice(0, 6),
      nextFit,
      priceHint,
      oldPrice,
      serviceFoot,
      longFoot,
      pageSub,
      theme: document.documentElement.getAttribute('data-theme') || 'light',
    }
  })
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Тариф и лимиты' }).waitFor()
    const metrics = await measure(page)
    report.checks[`usage-${viewport.name}`] = metrics
    if (metrics.natives) fail(`usage-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`usage-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (metrics.bars.length < 4) fail(`usage-${viewport.name}-bars`, `expected ≥4 progressbars, got ${metrics.bars.length}`)
    if (metrics.bars.some(b => b.height < 5 || b.height > 8)) {
      fail(`usage-${viewport.name}-bar-h`, `bar height off: ${JSON.stringify(metrics.bars.map(b => b.height))}`)
    }
    if (metrics.users) fail(`usage-${viewport.name}-users`, 'users row still present')
    if (metrics.pageSub) fail(`usage-${viewport.name}-sub`, 'page subtitle still present')
    if (metrics.nextFit) fail(`usage-${viewport.name}-fit`, 'upgrade.fit subtitle still present')
    if (metrics.oldPrice) fail(`usage-${viewport.name}-price-old`, 'old price footnote still present')
    if (!metrics.priceHint) fail(`usage-${viewport.name}-price`, '«оплата скоро» missing')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `usage-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  const metrics = await measure(page)
  report.checks['usage-dark-1440'] = metrics
  if (metrics.bars.length < 4) fail('usage-dark-bars', `bars: ${metrics.bars.length}`)
  if (metrics.natives) fail('usage-dark-native', `natives: ${metrics.natives}`)
  await shot(page, 'usage-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await page.evaluate(() => {
    const bars = [...document.querySelectorAll('[role="progressbar"]')].map(bar => {
      const fill = bar.querySelector('[class*="limitBarFill"]')
      const row = bar.closest('li')
      const free = row?.querySelector('[class*="limitFree"]')?.textContent?.trim() || ''
      const value = row?.querySelector('[class*="limitValue"]')?.textContent?.replace(/\s+/g, ' ').trim() || ''
      const rowBox = row?.getBoundingClientRect()
      const barBox = bar.getBoundingClientRect()
      return {
        label: bar.getAttribute('aria-label'),
        now: Number(bar.getAttribute('aria-valuenow')),
        max: Number(bar.getAttribute('aria-valuemax')),
        width: fill?.style.width || '',
        free,
        value,
        fullWidth: rowBox && barBox ? Math.abs(barBox.width - (rowBox.width - 28)) < 4 : false,
        nativeProgress: bar.tagName.toLowerCase() === 'progress',
      }
    })
    const overview = [...document.querySelectorAll('a,button')].find(el => /К обзору пространства/.test(el.textContent || ''))
    const recount = [...document.querySelectorAll('button')].find(el => el.textContent?.trim() === 'Пересчитать')
    return {
      bars,
      users: /Пользователи приложений/.test(document.body.innerText),
      pct: /\b\d{1,3}%\b/.test(document.body.innerText),
      serviceFoot: /Служебные записи в лимит не входят/.test(document.body.innerText),
      longFoot: /журнал изменений/.test(document.body.innerText),
      pageSub: /Сколько занимает/.test(document.body.innerText),
      fit: /Одна команда/.test(document.body.innerText),
      price: /оплата скоро/.test(document.body.innerText),
      overviewNowrap: overview ? getComputedStyle(overview).whiteSpace === 'nowrap' : false,
      recountNowrap: recount ? getComputedStyle(recount).whiteSpace === 'nowrap' : false,
      overviewH: overview ? Math.round(overview.getBoundingClientRect().height) : null,
      recountH: recount ? Math.round(recount.getBoundingClientRect().height) : null,
    }
  })
  report.checks['usage-1440-detail'] = detail
  if (detail.users) fail('detail-users', 'users row present')
  if (detail.pct) fail('detail-pct', 'percent column still shown')
  if (detail.pageSub) fail('detail-sub', 'page subtitle present')
  if (detail.fit) fail('detail-fit', 'fit subtitle present')
  if (!detail.price) fail('detail-price', 'оплата скоро missing')
  if (detail.longFoot) fail('detail-long-foot', 'long service footnote still present')
  if (detail.bars.some(b => b.nativeProgress)) fail('detail-native-progress', 'native <progress> used')
  if (detail.bars.some(b => !b.fullWidth)) fail('detail-bar-width', `bars not full row: ${JSON.stringify(detail.bars)}`)
  if (detail.bars.some(b => b.now > 0 && (!b.width || b.width === '0%'))) {
    fail('detail-min-fill', `zero fill with used>0: ${JSON.stringify(detail.bars)}`)
  }
  if (!detail.bars.every(b => /свободно/.test(b.free))) fail('detail-free', `free lines: ${JSON.stringify(detail.bars.map(b => b.free))}`)
  if (detail.overviewH && detail.recountH && Math.abs(detail.overviewH - detail.recountH) > 2) {
    fail('detail-btn-h', `btn heights ${detail.overviewH}/${detail.recountH}`)
  }
  if (!detail.overviewNowrap || !detail.recountNowrap) fail('detail-nowrap', 'button text wraps')
})

await browser.close()

report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'usage-limits-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
