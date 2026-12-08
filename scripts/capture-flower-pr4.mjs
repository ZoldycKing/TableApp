#!/usr/bin/env node
/**
 * Flower PR4 review screenshots.
 * Sales/stock seed shots run BEFORE any sell so capture never pollutes the journal.
 * Success 1440 + 390 and stock-after-sale run after a single disposable sell.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr4.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-shop-pr4')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const kassa = fixture.kassaUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const sales = fixture.salesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const sklad = fixture.skladUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

async function settle(page, ms = 700) {
  await page.waitForTimeout(ms)
}

async function blur(page) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
}

async function shot(page, name) {
  await blur(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `flower-pr4-${file}`))
  copyFileSync(path, join(artDir, file))
  console.log('saved', file)
}

async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function addTiles(page, count = 3) {
  let tiles = page.locator('button[data-flower-kassa-tile]:not([disabled])')
  if (await tiles.count() === 0) {
    tiles = page.locator('button[class*="flowerKassaTile"]:not([disabled])')
  }
  await tiles.first().waitFor({ state: 'visible', timeout: 15000 })
  const n = Math.min(count, await tiles.count())
  for (let i = 0; i < n; i += 1) {
    await tiles.nth(i).click()
    await settle(page, 250)
  }
}

async function sellOnce(page) {
  await addTiles(page, 3)
  await settle(page, 400)
  await page.getByRole('button', { name: /^Продать/ }).first().click()
  await page.locator('[class*="flowerKassaSuccess"]').first().waitFor({ state: 'visible', timeout: 25000 })
  await page.getByText(/Продажа оформлена/i).first().waitFor({ state: 'visible', timeout: 10000 })
  const err = await page.getByText(/Не удалось выполнить шаг|Изменения отменены/).first().isVisible().catch(() => false)
  if (err) throw new Error('Sale success UI shown with rolled-back error')
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
const [name, value] = cookie.split('=')
await context.addCookies([{ name, value, url: BASE }])
const page = await context.newPage()

console.log('sales journal (clean seed, before sell)')
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(sales, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await page.getByText(/Выручка за день|Маржа за день|Продажи/).first().waitFor({ state: 'visible', timeout: 15000 })
await shot(page, 'sales-1440')
await forceDark(page)
await shot(page, 'sales-1440-light')
await forceLight(page)

await page.setViewportSize({ width: 390, height: 844 })
await page.goto(sales, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'sales-390')

console.log('stock baseline (before sell)')
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(sklad, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'stock-1440')

console.log('kassa 1440 empty')
await page.goto(kassa, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await page.getByText(/Нажмите на цветок слева|Букет/).first().waitFor({ state: 'visible', timeout: 15000 })
await shot(page, 'kassa-1440-empty')

await addTiles(page, 3)
await settle(page, 400)
await page.locator('[data-selected]').first().waitFor({ state: 'visible', timeout: 10000 })
await shot(page, 'kassa-1440-filled')

await forceDark(page)
await shot(page, 'kassa-1440-light')
await forceLight(page)

console.log('kassa 390 bar + sheet')
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(kassa, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await addTiles(page, 3)
await settle(page, 400)
await shot(page, 'kassa-390-bar')

const barMain = page.locator('[class*="flowerKassaMobileBarMain"]').first()
await barMain.waitFor({ state: 'visible', timeout: 10000 })
await barMain.click()
await settle(page, 500)
await page.locator('[class*="flowerKassaSheet"]').first().waitFor({ state: 'visible', timeout: 10000 })
await shot(page, 'kassa-390-sheet')

console.log('success 1440')
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(kassa, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await sellOnce(page)
await shot(page, 'kassa-success-1440')
await shot(page, 'kassa-success')

console.log('success 390 (fresh fill + sell)')
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(kassa, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await sellOnce(page)
await shot(page, 'kassa-success-390')

console.log('stock after sale')
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(sklad, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'stock-1440-after-sale')

await browser.close()
console.log('done', outDir)
