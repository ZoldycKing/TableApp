/**
 * Скрины и self-check для /pay/[id] (аудит T — платёжный поток).
 * Требует PAYMENTS_MODE=test и сессию владельца.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/pay-kit')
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

const report = { shots: [], checks: {}, failures: [], paymentId: null }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(200)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: true })
  await copyFile(file, path.join(ART, `pay-kit-${name}.png`))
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
    await page.addInitScript(() => document.documentElement.setAttribute('data-theme', 'light'))
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

async function measure(page, pathName) {
  return page.evaluate((route) => {
    const visible = (el) => el instanceof HTMLElement && el.offsetParent !== null
    const parseColor = (value) => {
      const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i)
      if (!m) return null
      return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] }
    }
    const luminance = ({ r, g, b }) => {
      const channel = (c) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const contrast = (fg, bg) => {
      const L1 = luminance(fg)
      const L2 = luminance(bg)
      const lighter = Math.max(L1, L2)
      const darker = Math.min(L1, L2)
      return (lighter + 0.05) / (darker + 0.05)
    }
    const solidBg = (el) => {
      let node = el
      while (node && node !== document.documentElement) {
        const color = parseColor(getComputedStyle(node).backgroundColor)
        if (color && color.a > 0.95) return color
        node = node.parentElement
      }
      return parseColor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }
    }

    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"], input[type="time"], input[type="checkbox"]')]
      .filter(visible)
      .map(el => ({ tag: el.tagName, type: el.getAttribute('type') }))
    const primaries = [...document.querySelectorAll('[data-variant="primary"]')]
      .filter(visible)
      .map(el => el.textContent?.trim() || '')
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        if (!visible(btn)) return false
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const platform = [...document.querySelectorAll('[class*="platform-primary"], [class*="platform-secondary"]')]
      .filter(visible).length
    const nativeDialogs = [...document.querySelectorAll('dialog')].filter(el => el.open).length
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const badDates = [...document.body.innerText.matchAll(/\b\d{1,2}\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)/gi)].length
    const isoDates = [...document.body.innerText.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].length

    const sample = document.querySelector('h1') || document.querySelector('main p') || document.body
    const fg = parseColor(getComputedStyle(sample).color)
    const bg = solidBg(sample)
    const textContrast = fg && bg ? Math.round(contrast(fg, bg) * 100) / 100 : null

    return {
      path: route,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      natives: natives.length,
      nativeDetails: natives,
      primaries,
      primaryCount: primaries.length,
      wraps,
      platform,
      nativeDialogs,
      dates: dates.slice(0, 8),
      badDates,
      isoDates,
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      textContrast,
      body: document.body.innerText.slice(0, 400),
    }
  }, pathName)
}

function assertClean(key, metrics, { allowPrimary = 1 } = {}) {
  report.checks[key] = metrics
  if (metrics.natives) fail(`${key}-native`, `natives=${metrics.natives} ${JSON.stringify(metrics.nativeDetails)}`)
  if (metrics.nativeDialogs) fail(`${key}-dialog`, `open native <dialog>: ${metrics.nativeDialogs}`)
  if (metrics.platform) fail(`${key}-platform`, `platform-* classes visible: ${metrics.platform}`)
  if (metrics.primaryCount > allowPrimary) fail(`${key}-primary`, `primaries=${metrics.primaryCount} (${metrics.primaries.join(' | ')})`)
  if (metrics.wraps.length) fail(`${key}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
  if (metrics.badDates || metrics.isoDates) fail(`${key}-dates`, `bad/iso dates bad=${metrics.badDates} iso=${metrics.isoDates}`)
  if (metrics.textContrast != null && metrics.textContrast < 4.5) {
    fail(`${key}-contrast`, `text contrast ${metrics.textContrast} < 4.5`)
  }
  if (!metrics.h1) fail(`${key}-h1`, 'missing h1')
}

async function ensurePayment(browser) {
  if (process.env.PAYMENT_ID) return process.env.PAYMENT_ID
  let paymentId = null
  await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
    await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('button', { name: 'Сменить тариф' }).click()
    await page.getByRole('dialog').waitFor()
    const pay = page.getByRole('button', { name: /Выбрать/ }).first()
    if (!(await pay.isVisible().catch(() => false))) {
      // Fallback: any non-current paid plan CTA
      const alt = page.getByRole('button', { name: /Оставить заявку|Выбрать/ }).first()
      await alt.click()
    } else {
      await pay.click()
    }
    await page.waitForURL(/\/pay\//, { timeout: 15000 })
    paymentId = page.url().split('/pay/')[1]?.split('?')[0]
  })
  if (!paymentId) throw new Error('failed to create test payment')
  return paymentId
}

async function setPaymentStatus(id, status) {
  const { spawnSync } = await import('node:child_process')
  const result = spawnSync(
    'pnpm',
    ['exec', 'tsx', 'scripts/set-payment-status.mts', id, status],
    {
      cwd: path.join(ROOT, 'packages/db'),
      encoding: 'utf8',
      env: process.env,
    },
  )
  if (result.status !== 0) {
    console.error(result.stdout, result.stderr)
    throw new Error(`failed to set payment status: ${result.status}`)
  }
  console.log(result.stdout.trim())
}

const browser = await chromium.launch({ headless: true })
const paymentId = await ensurePayment(browser)
report.paymentId = paymentId
console.log('payment', paymentId)

// Reset to pending for waiting shots
await setPaymentStatus(paymentId, 'pending')

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: /Оплата тарифа/ }).waitFor()
    const metrics = await measure(page, `/pay/${paymentId}`)
    assertClean(`waiting-${viewport.name}`, metrics)
    if (!/ожидает оплаты/.test(metrics.body)) fail(`waiting-${viewport.name}-status`, 'missing wait badge')
    await shot(page, `waiting-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  const metrics = await measure(page, 'waiting-light')
  assertClean('waiting-dark-1440', metrics)
  await shot(page, 'waiting-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'dark', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  assertClean('waiting-dark-390', await measure(page, 'waiting-dark-390'))
  await shot(page, 'waiting-dark-390')
})

// Loading (demo)
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}?demo=loading`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: /Применяем/ }).waitFor()
  assertClean('loading-1440', await measure(page, 'loading'))
  await shot(page, 'loading-1440')
})

// Error (demo)
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}?demo=error`, { waitUntil: 'networkidle' })
  await page.getByRole('alert').filter({ hasText: /Не применено|не найден/ }).waitFor()
  const metrics = await measure(page, 'error')
  assertClean('error-1440', metrics)
  if (!/Не применено|не найден/.test(metrics.body)) fail('error-1440-copy', 'missing error alert')
  await shot(page, 'error-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'light', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}?demo=error`, { waitUntil: 'networkidle' })
  await page.getByRole('alert').filter({ hasText: /Не применено|не найден/ }).waitFor()
  assertClean('error-390', await measure(page, 'error-390'))
  await shot(page, 'error-390')
})

// Success
await setPaymentStatus(paymentId, 'succeeded')
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'К использованию' }).waitFor()
  const metrics = await measure(page, 'success')
  assertClean('success-1440', metrics)
  if (!/оплачен/.test(metrics.body)) fail('success-1440-status', 'missing ok badge')
  await shot(page, 'success-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'light', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'К использованию' }).waitFor()
  assertClean('success-390', await measure(page, 'success-390'))
  await shot(page, 'success-390')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/pay/${paymentId}`, { waitUntil: 'networkidle' })
  await page.getByRole('link', { name: 'К использованию' }).waitFor()
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  assertClean('success-dark-1440', await measure(page, 'success-light'))
  await shot(page, 'success-dark-1440')
})

// Leave payment pending again for local reuse
await setPaymentStatus(paymentId, 'pending')

await browser.close()

const reportPath = path.join(OUT, 'report.json')
await writeFile(reportPath, JSON.stringify(report, null, 2))
await copyFile(reportPath, path.join(ART, 'pay-kit-report.json'))

if (report.failures.length) {
  console.error(`\n${report.failures.length} failure(s)`)
  process.exit(1)
}
console.log(`\nOK ${report.shots.length} shots, natives=0, payment=${paymentId}`)
