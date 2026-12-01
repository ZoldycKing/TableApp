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

async function shot(page, name, { fullPage = false } = {}) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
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
    const main = document.querySelector('main')
    const foot = document.querySelector('footer')
    const footButtons = foot
      ? [...foot.querySelectorAll('a, button')].filter(el => el.offsetParent !== null)
      : []
    const footHeights = footButtons.map(el => Math.round(el.getBoundingClientRect().height))
    const help = [...document.querySelectorAll('button, a')]
      .find(el => /Помощь с этим шагом/.test(el.textContent || ''))
    const helpInFooter = Boolean(help && foot?.contains(help))
    const helpUnderlined = help
      ? getComputedStyle(help).textDecorationLine.includes('underline')
      : false
    const mobileLabel = document.querySelector('[aria-label="Шаги подготовки"] p')?.textContent?.trim() || ''
    const desktopSteps = [...document.querySelectorAll('[aria-label="Шаги подготовки"] ol a')]
      .filter(el => el.offsetParent !== null).length
    const progress = Boolean(document.querySelector('[role="progressbar"]'))
    const aloneMentions = (document.body.innerText.match(/работаете один/gi) || []).length
    const importOutside = [...document.querySelectorAll('a')]
      .filter(el => el.offsetParent !== null && /^Импорт в «/.test(el.textContent || ''))
      .length
    const importInCard = [...document.querySelectorAll('a, button')]
      .filter(el => el.offsetParent !== null && /Импорт из Excel\/CSV/.test(el.textContent || ''))
      .length
    const nav = document.querySelector('[aria-label="Шаги подготовки"]')
    const task = document.querySelector('[data-guide="setup-task"]')
    const navWidth = nav ? Math.round(nav.getBoundingClientRect().width) : 0
    const taskWidth = task ? Math.round(task.getBoundingClientRect().width) : 0
    const footWidth = foot ? Math.round(foot.getBoundingClientRect().width) : 0
    const mainWidth = main ? Math.round(main.getBoundingClientRect().width) : 0
    return {
      url: location.pathname + location.search,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      steps: document.querySelectorAll('[aria-label="Шаги подготовки"] a').length,
      natives,
      wraps,
      platform,
      cards,
      editor: Boolean(document.querySelector('[data-builder], [class*="builder"]')) || /Каталог|Конструктор|Разделы/.test(document.body.innerText.slice(0, 400)),
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      footCount: footButtons.length,
      footLabels: footButtons.map(el => el.textContent?.trim()),
      footHeights,
      helpInFooter,
      helpUnderlined,
      mobileLabel,
      desktopSteps,
      progress,
      aloneMentions,
      importOutside,
      importInCard,
      mainWidth,
      navWidth,
      taskWidth,
      footWidth,
    }
  })
}

const browser = await chromium.launch({ headless: true })
const baseSetup = `${BASE}/setup?app=${encodeURIComponent(SETUP_APP)}`
const STEPS = ['business', 'data', 'work', 'review']

for (const step of STEPS) {
  for (const viewport of VIEWPORTS) {
    await withPage(browser, viewport, 'light', async (page) => {
      await page.goto(`${baseSetup}&step=${step}`, { waitUntil: 'networkidle' })
      await dismissHelp(page)
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 20000 })
      const metrics = await measure(page)
      report.checks[`setup-${step}-${viewport.name}`] = metrics
      if (/^\/apps\//.test(metrics.url)) fail(`setup-${step}-${viewport.name}-redirect`, metrics.url)
      if (metrics.h1 !== 'Настройка приложения' && metrics.h1 !== 'Приложение из ваших таблиц') {
        fail(`setup-${step}-${viewport.name}-h1`, metrics.h1)
      }
      if (step !== 'review') {
        if (metrics.natives) fail(`setup-${step}-${viewport.name}-native`, String(metrics.natives))
        if (metrics.platform) fail(`setup-${step}-${viewport.name}-platform`, String(metrics.platform))
        if (metrics.helpUnderlined) fail(`setup-${step}-${viewport.name}-help-underline`, 'help underlined by default')
      }
      if (metrics.wraps.length) fail(`setup-${step}-${viewport.name}-wrap`, metrics.wraps.join(','))
      if (metrics.footCount !== 2) fail(`setup-${step}-${viewport.name}-foot`, String(metrics.footLabels))
      if (new Set(metrics.footHeights).size > 1) {
        fail(`setup-${step}-${viewport.name}-foot-height`, metrics.footHeights.join(','))
      }
      if (metrics.helpInFooter) fail(`setup-${step}-${viewport.name}-help-foot`, 'help still under footer')
      if (viewport.width < 768) {
        if (!/Шаг \d из \d/.test(metrics.mobileLabel)) {
          fail(`setup-${step}-${viewport.name}-mobile-step`, metrics.mobileLabel)
        }
        if (!metrics.progress) fail(`setup-${step}-${viewport.name}-progress`, 'missing progressbar')
      } else if (step !== 'review' || metrics.desktopSteps) {
        if (metrics.desktopSteps < 4) fail(`setup-${step}-${viewport.name}-desktop-steps`, String(metrics.desktopSteps))
      }
      if (step === 'work' && metrics.aloneMentions > 1) {
        fail(`setup-${step}-${viewport.name}-alone-copy`, String(metrics.aloneMentions))
      }
      if (step === 'data') {
        if (metrics.importOutside) fail(`setup-${step}-${viewport.name}-import-out`, String(metrics.importOutside))
        if (!metrics.importInCard) fail(`setup-${step}-${viewport.name}-import-in`, 'missing import button')
      }
      if (viewport.width >= 1440 && step !== 'review') {
        if (metrics.mainWidth > 760) fail(`setup-${step}-${viewport.name}-width`, String(metrics.mainWidth))
        if (Math.abs(metrics.navWidth - metrics.footWidth) > 2 || Math.abs(metrics.taskWidth - metrics.footWidth) > 2) {
          fail(`setup-${step}-${viewport.name}-align`, `${metrics.navWidth}/${metrics.taskWidth}/${metrics.footWidth}`)
        }
      }
      if (viewport.name === '390' || viewport.name === '1440') {
        await shot(page, `${step}-${viewport.name}`, { fullPage: step === 'review' })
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

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'dark', async (page) => {
  await page.goto(`${baseSetup}&step=review`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
  await page.waitForTimeout(200)
  report.checks['setup-review-dark-390'] = await measure(page)
  await shot(page, 'review-dark-390')
})

await browser.close()
report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'setup-kit-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
