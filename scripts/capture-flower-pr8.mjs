#!/usr/bin/env node
import { chromium } from 'playwright'
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr8.json', 'utf8'))
const outDir = join(process.cwd(), 'artifacts/flower-reports')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const [cookieName, ...cookieRest] = cookie.split('=')
const cookieValue = cookieRest.join('=')

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
await context.addCookies([{ name: cookieName, value: cookieValue, domain: '127.0.0.1', path: '/' }])
const page = await context.newPage()

async function forceScheme(scheme) {
  await page.evaluate(value => {
    if (value === 'dark') document.documentElement.setAttribute('data-theme', 'light')
    else document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', value))
  }, scheme)
}

async function shot(name, width, height = 900) {
  await page.setViewportSize({ width, height })
  await page.waitForTimeout(500)
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  const file = `${name}.png`
  await page.screenshot({ path: join(outDir, file), fullPage: false })
  copyFileSync(join(outDir, file), join(artDir, `flower-reports-${file}`))
  console.log('saved', file)
}

await page.goto(`${fixture.reportsUrl}&reportPeriod=30d`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1400)
await forceScheme('light')
await page.waitForSelector('[data-flower-reports]')
await shot('reports-1440', 1440)

await forceScheme('dark')
await page.waitForTimeout(400)
await shot('reports-1440-light', 1440)

await forceScheme('light')
await shot('reports-390', 390, 844)
await shot('reports-768', 768, 1100)

await page.setViewportSize({ width: 1440, height: 900 })
await page.getByRole('button', { name: 'Период' }).click()
await page.waitForTimeout(300)
await page.locator('[data-flower-report-range] button').first().click()
await page.waitForTimeout(400)
await shot('period-picker-1440', 1440)
await page.keyboard.press('Escape')

await page.goto(`${fixture.reportsUrl}&reportPeriod=custom&reportFrom=2025-01-05&reportTo=2025-01-06`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await forceScheme('light')
await shot('reports-empty-1440', 1440)

await page.goto(`${fixture.reportsUrl}&reportPeriod=today`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
await forceScheme('light')
await shot('reports-today-1440', 1440)

await page.goto(fixture.todayUrl, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await forceScheme('light')
await shot('today-1440', 1440)

await page.goto(fixture.ordersUrl, { waitUntil: 'networkidle' })
await page.waitForTimeout(1000)
await forceScheme('light')
await shot('orders-board-1440', 1440)

await browser.close()
console.log('done')
