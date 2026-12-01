/**
 * Скрины и self-check для /setup (аудит T-23).
 * Нужен v1-приложение (без formatVersion=2), иначе редирект в AppEditor.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/setup-kit')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/workspace.txt', 'utf8')).trim()
const SETUP_APP = process.env.SETUP_APP_ID || 'app_27rnh0nsa6ykuppl'

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: SETUP_APP }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `setup-kit-${name}.png`))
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
    await page.addInitScript(() => document.documentElement.setAttribute('data-theme', 'dark'))
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

async function measure(page) {
  return page.evaluate(() => {
    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"], input[type="time"], input[type="checkbox"]')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const platform = [...document.querySelectorAll('[class*="platform-primary"], [class*="platform-secondary"], .platform-status')]
      .filter(el => el.offsetParent !== null).length
    const cards = [...document.querySelectorAll('[class*="rounded-2xl"][class*="border"]')]
      .filter(el => el.offsetParent !== null).length
    return {
      url: location.pathname + location.search,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      steps: document.querySelectorAll('[aria-label="Шаги подготовки"] a').length,
      natives,
      wraps,
      platform,
      cards,
      editor: Boolean(document.querySelector('[class*="AppEditor"], [data-builder]')) || /Каталог|Конструктор/.test(document.body.innerText.slice(0, 200)),
      theme: document.documentElement.getAttribute('data-theme') || 'light',
    }
  })
}

const browser = await chromium.launch({ headless: true })
const baseSetup = `${BASE}/setup?app=${encodeURIComponent(SETUP_APP)}`

for (const step of ['business', 'data', 'work']) {
  for (const viewport of VIEWPORTS) {
    await withPage(browser, viewport, 'light', async (page) => {
      await page.goto(`${baseSetup}&step=${step}`, { waitUntil: 'networkidle' })
      await dismissHelp(page)
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15000 })
      const metrics = await measure(page)
      report.checks[`setup-${step}-${viewport.name}`] = metrics
      if (/^\/apps\//.test(metrics.url)) fail(`setup-${step}-${viewport.name}-redirect`, metrics.url)
      if (metrics.h1 !== 'Настройка приложения' && metrics.h1 !== 'Приложение из ваших таблиц') {
        fail(`setup-${step}-${viewport.name}-h1`, metrics.h1)
      }
      if (metrics.natives) fail(`setup-${step}-${viewport.name}-native`, String(metrics.natives))
      if (metrics.wraps.length) fail(`setup-${step}-${viewport.name}-wrap`, metrics.wraps.join(','))
      if (metrics.platform) fail(`setup-${step}-${viewport.name}-platform`, String(metrics.platform))
      if (viewport.name === '390' || viewport.name === '1440') {
        await shot(page, `${step}-${viewport.name}`)
      }
    })
  }
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${baseSetup}&step=data`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.waitForTimeout(200)
  report.checks['setup-data-dark-1440'] = await measure(page)
  await shot(page, 'data-dark-1440')
})

await browser.close()
report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'setup-kit-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
