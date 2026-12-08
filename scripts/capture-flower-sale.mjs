#!/usr/bin/env node
/**
 * Flower sale-hall screenshots + storefront leftover check.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-sale.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-sale-hall')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const sale = fixture.saleUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

async function settle(page, ms = 700) {
  await page.waitForTimeout(ms)
}

async function gotoReady(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 1200)
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 800)
}

async function blur(page) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
}

async function shot(page, name, { fullPage = false } = {}) {
  await blur(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage })
  copyFileSync(path, join(artDir, file))
  copyFileSync(path, join(artDir, `flower-sale-${file}`))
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

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
await context.addCookies([{
  name: cookie.split('=')[0],
  value: cookie.split('=').slice(1).join('='),
  domain: '127.0.0.1',
  path: '/',
}])
const page = await context.newPage()

console.log('sale 1440 — search роз + 3 bouquet lines')
await page.setViewportSize({ width: 1440, height: 900 })
await gotoReady(page, sale)
await forceLight(page)
await page.getByRole('heading', { name: /Продажа в зале/ }).first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {})
await page.locator('[data-flower-sale-hall]').first().waitFor({ state: 'visible', timeout: 30000 })
const search = page.locator('[data-flower-sale-hall] input[placeholder*="штрихкод"], [data-flower-sale-hall] input[placeholder*="Название"]').first()
await search.waitFor({ state: 'visible', timeout: 20000 })
await page.locator('[class*="flowerSaleRow"]').first().waitFor({ state: 'visible', timeout: 30000 })
await search.fill('роз')
await settle(page, 500)
// Add three distinct rose rows via highlight + Enter
for (let i = 0; i < 3; i += 1) {
  await search.press('Enter')
  await settle(page, 350)
  await search.press('ArrowDown')
  await settle(page, 200)
}
await settle(page, 400)
await shot(page, 'sale-1440')

console.log('sale 1440 empty search')
await search.fill('zzzzz-not-found')
await settle(page, 400)
await shot(page, 'sale-1440-empty')

console.log('sale 1440 dark')
await search.fill('роз')
await settle(page, 400)
await forceDark(page)
await shot(page, 'sale-1440-light')
await forceLight(page)

console.log('sale 390 list + bottom bar')
await page.setViewportSize({ width: 390, height: 844 })
await gotoReady(page, sale)
await forceLight(page)
await page.locator('[data-flower-sale-hall]').first().waitFor({ state: 'visible', timeout: 30000 })
await page.locator('[class*="flowerSaleRow"], [class*="flowerSaleEmpty"]').first().waitFor({ state: 'visible', timeout: 30000 })
await page.locator('[class*="flowerKassaMobileBar"]').first().waitFor({ state: 'visible', timeout: 15000 })
await shot(page, 'sale-390')

console.log('sale 390 sheet')
const bar = page.locator('[class*="flowerKassaMobileBarMain"]').first()
await bar.click()
await settle(page, 600)
await page.locator('[class*="flowerKassaSheet"]').first().waitFor({ state: 'visible', timeout: 10000 })
await shot(page, 'sale-390-sheet')

console.log('storefront 1440')
const guest = await browser.newContext()
const guestPage = await guest.newPage()
await guestPage.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guestPage, storefront)
await forceLight(guestPage)
await guestPage.locator('[data-flower-client-header], [class*="flowerClientHeader"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guestPage.locator('[class*="flowerStorefrontChip"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guestPage.getByRole('button', { name: /^В корзину$/ }).first().waitFor({ state: 'visible', timeout: 30000 })
await shot(guestPage, 'storefront-1440')

await browser.close()
console.log('done')
