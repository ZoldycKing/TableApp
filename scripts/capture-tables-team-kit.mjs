/**
 * Скрины и self-check для /tables + /team (аудит T-23, PR кабинета).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/tables-team-kit')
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
  await copyFile(file, path.join(ART, `tables-team-${name}.png`))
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
      document.documentElement.setAttribute('data-theme', 'dark')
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
    const main = document.querySelector('main')
    const h1 = document.querySelector('h1')
    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"]')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const cards = [...document.querySelectorAll('article')].filter(el => el.offsetParent !== null).length
    const buttons = [...document.querySelectorAll('header [data-size="sm"]')].map(btn => ({
      text: btn.textContent?.trim(),
      width: Math.round(btn.getBoundingClientRect().width),
      nowrap: getComputedStyle(btn).whiteSpace === 'nowrap',
    }))
    const tabBar = document.querySelector('[data-mobile-tabbar], nav[aria-label="Разделы"], [class*="tabBar"]')
    const mainBox = main?.getBoundingClientRect()
    const clipped = mainBox
      ? [...main.querySelectorAll('button, a, h1, h2, p')].slice(0, 40).some(el => {
        const r = el.getBoundingClientRect()
        return r.bottom > window.innerHeight - 8 && r.top < window.innerHeight && window.innerWidth < 760
      })
      : false
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const badDates = [...document.body.innerText.matchAll(/\b\d{1,2}\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)/gi)]
    const sage = getComputedStyle(document.documentElement).getPropertyValue('--sc-logo-sage').trim()
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--sc-accent').trim()
    const hexHits = (document.documentElement.outerHTML.match(/#3[Ff]6[Bb]5[Cc]/g) || []).length
    return {
      path: pathName,
      h1: h1?.textContent?.trim() || '',
      natives,
      wraps,
      cards,
      buttons,
      clipped,
      dates: dates.slice(0, 8),
      badDates: badDates.length,
      sage,
      accent,
      hexHits,
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      panelRows: document.querySelectorAll('[class*="panelRow"], [class*="memberRow"]').length,
      emptyBox: Boolean(document.querySelector('[class*="emptyBox"]')),
    }
  }, route)
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/tables`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Таблицы' }).waitFor()
    const metrics = await measure(page, '/tables')
    report.checks[`tables-${viewport.name}`] = metrics
    if (metrics.natives) fail(`tables-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`tables-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (metrics.cards) fail(`tables-${viewport.name}-cards`, `decorative cards still present: ${metrics.cards}`)
    if (metrics.badDates) fail(`tables-${viewport.name}-dates`, 'non DD.MM.YYYY dates found')
    if (metrics.emptyBox) fail(`tables-${viewport.name}-emptyBox`, 'emptyBox chrome still present')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `tables-${viewport.name}`)
  })

  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/team`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Команда и доступ' }).waitFor()
    const metrics = await measure(page, '/team')
    report.checks[`team-${viewport.name}`] = metrics
    if (metrics.natives) fail(`team-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`team-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `team-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/tables`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.waitForTimeout(200)
  report.checks['tables-dark-1440'] = await measure(page, '/tables')
  await shot(page, 'tables-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/team`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.waitForTimeout(200)
  report.checks['team-dark-1440'] = await measure(page, '/team')
  await shot(page, 'team-dark-1440')
})

// Equal-width header actions on team 1440
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/team`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const widths = await page.evaluate(() => {
    const acts = [...document.querySelectorAll('header [data-size="sm"]')]
    return acts.map(btn => ({
      text: btn.textContent?.trim(),
      width: Math.round(btn.getBoundingClientRect().width),
      height: Math.round(btn.getBoundingClientRect().height),
      nowrap: getComputedStyle(btn).whiteSpace === 'nowrap',
    }))
  })
  report.checks['team-button-widths'] = widths
  if (widths.some(btn => !btn.nowrap)) fail('team-nowrap', 'header button text wraps')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/tables`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const sample = await page.evaluate(() => {
    const row = document.querySelector('[class*="panelRow"]')
    if (!row) return null
    const icon = row.querySelector('svg, [class*="appIcon"], [class*="AppIcon"], span')
    const iconBox = icon?.getBoundingClientRect()
    const rowBox = row.getBoundingClientRect()
    return {
      rowHeight: Math.round(rowBox.height),
      iconCentered: iconBox
        ? Math.abs((iconBox.top + iconBox.bottom) / 2 - (rowBox.top + rowBox.bottom) / 2) < 8
        : false,
      date: [...row.querySelectorAll('span')].map(el => el.textContent?.trim()).find(t => /^\d{2}\.\d{2}\.\d{4}$/.test(t || '')),
    }
  })
  report.checks['tables-row-geometry'] = sample
  if (sample && !sample.iconCentered) fail('tables-icon-center', 'row icon not vertically centered')
  if (sample && !sample.date) fail('tables-date-format', 'missing DD.MM.YYYY in row')
})

await browser.close()

report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'tables-team-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
