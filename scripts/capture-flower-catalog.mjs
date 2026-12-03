#!/usr/bin/env node
/**
 * Flower catalog + delivery review screenshots.
 * Requires /tmp/flower-catalog.json and web on BASE (default :3917).
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-catalog.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-catalog-delivery')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const checkout = fixture.checkoutUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const catalog = fixture.catalogUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const editor = fixture.editorUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-catalog-${file}`))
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
    document.documentElement.setAttribute('data-theme', 'dark')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'dark'))
  })
  await settle(page)
}

const browser = await chromium.launch({ headless: true })
const guestContext = await browser.newContext()
const guest = await guestContext.newPage()

console.log('storefront-1440 with category chips')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, storefront)
await forceLight(guest)
await guest.locator('[data-flower-storefront], [class*="flowerStorefront"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.getByRole('tab', { name: /Все|Букеты|Свечи/ }).first().waitFor({ state: 'visible', timeout: 30000 }).catch(() => {})
await guest.locator('[class*="flowerStorefrontChip"], [role="tab"]').first().waitFor({ state: 'visible', timeout: 30000 })
await shot(guest, 'storefront-1440')

console.log('storefront-390')
await guest.setViewportSize({ width: 390, height: 844 })
await gotoReady(guest, storefront)
await forceLight(guest)
await settle(guest, 600)
await shot(guest, 'storefront-390')

console.log('bouquet-detail with upsell')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, storefront)
await forceLight(guest)
const bouquetsTab = guest.getByRole('tab', { name: /Букеты/ }).first()
if (await bouquetsTab.count()) {
  await bouquetsTab.click()
  await settle(guest, 500)
}
const cardTitle = guest.locator('[class*="flowerStorefrontCardTitle"]').first()
await cardTitle.waitFor({ state: 'visible', timeout: 20000 })
await cardTitle.click()
await settle(guest, 700)
await guest.locator('[role="dialog"]').first().waitFor({ state: 'visible', timeout: 10000 })
await guest.getByText(/Добавить к букету/).first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
await shot(guest, 'bouquet-detail-upsell-1440')
await guest.keyboard.press('Escape')
await settle(guest, 300)

console.log('checkout-1440 with business slots (one disabled)')
await guest.setViewportSize({ width: 1440, height: 900 })
// Ensure cart has something
await gotoReady(guest, storefront)
await forceLight(guest)
const addBtn = guest.getByRole('button', { name: /^В корзину$/ }).first()
if (await addBtn.count()) {
  await addBtn.click()
  await settle(guest, 400)
}
await gotoReady(guest, checkout)
await forceLight(guest)
await guest.locator('[data-flower-checkout-editor], [class*="flowerCheckout"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.getByText(/Интервал|Оформление/).first().waitFor({ state: 'visible', timeout: 20000 })
// Prefer a day where some slots are disabled — today with DEMO_NOW noon leaves morning slots past
await settle(guest, 600)
await shot(guest, 'checkout-1440')

const ownerContext = await browser.newContext()
await ownerContext.addCookies([{
  name: cookie.split('=')[0],
  value: cookie.split('=').slice(1).join('='),
  domain: '127.0.0.1',
  path: '/',
}])
const owner = await ownerContext.newPage()

console.log('catalog-owner-1440')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, catalog)
await forceLight(owner)
await owner.getByText(/Товары|На витрине|Категори/i).first().waitFor({ state: 'visible', timeout: 30000 })
await shot(owner, 'catalog-owner-1440')

console.log('product-editor-1440')
const productRow = owner.locator('button, article, [role="button"]').filter({ hasText: /Свеча|Кружка|Мишка|Ваза|Открытка/ }).first()
if (await productRow.count()) {
  await productRow.click()
  await settle(owner, 800)
} else {
  const add = owner.getByRole('button', { name: /Добавить товар/ }).first()
  if (await add.count()) await add.click()
  await settle(owner, 800)
}
await owner.locator('[role="dialog"], [class*="flowerCatalog"]').first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
await shot(owner, 'product-editor-1440')
await owner.keyboard.press('Escape').catch(() => {})

console.log('delivery-settings-1440 + dark + 390')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, editor)
await forceLight(owner)
// Open appearance / flower settings
async function openFlowerDeliverySettings(page) {
  const appearance = page.getByRole('button', { name: /Оформление|Внешний вид/ }).or(page.getByRole('tab', { name: /Оформление|Внешний вид/ }))
  if (await appearance.count()) {
    await appearance.first().click()
    await settle(page, 500)
  }
  const flowerNav = page.getByRole('button', { name: 'Склад цветка' }).first()
  await flowerNav.waitFor({ state: 'visible', timeout: 20000 })
  await flowerNav.click()
  await settle(page, 600)
  const delivery = page.getByText(/^Доставка$/).first()
  await delivery.waitFor({ state: 'visible', timeout: 20000 })
  await delivery.scrollIntoViewIfNeeded()
  await settle(page, 400)
}

await openFlowerDeliverySettings(owner)
await shot(owner, 'delivery-settings-1440')
await forceDark(owner)
await shot(owner, 'delivery-settings-1440-dark')
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, editor)
await forceLight(owner)
await openFlowerDeliverySettings(owner)
await shot(owner, 'delivery-settings-390')

await browser.close()
console.log('done')
