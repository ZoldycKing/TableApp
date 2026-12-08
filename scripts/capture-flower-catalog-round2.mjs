#!/usr/bin/env node
/** Round-2 review shots for catalog + delivery. Requires /tmp/flower-catalog.json and :3917. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-catalog.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-catalog-delivery')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const url = u => u.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const storefront = url(fixture.storefrontUrl)
const checkout = url(fixture.checkoutUrl)
const catalog = url(fixture.catalogUrl)
const delivery = url(fixture.deliveryUrl)
const kassa = url(fixture.kassaUrl)

async function settle(page, ms = 700) { await page.waitForTimeout(ms) }
async function gotoReady(page, href) {
  await page.goto(href, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 1000)
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 700)
}
async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page, 400)
}
async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page, 400)
}
async function shot(page, name) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  const path = join(outDir, `${name}.png`)
  await page.screenshot({ path })
  copyFileSync(path, join(artDir, `${name}.png`))
  copyFileSync(path, join(artDir, `flower-catalog-${name}.png`))
  console.log('saved', name)
}
function staffCookies(context) {
  const parts = [
    fixture.ownerCookie,
    fixture.sessionCookie || 'tableapp_session=ses_flowercatalog_ws',
    fixture.workspaceCookie || 'tableapp_workspace=wsp_flowercatalogvisual',
  ]
  return parts.filter(Boolean).map(raw => {
    const [name, ...rest] = raw.split('=')
    return { name, value: rest.join('='), domain: '127.0.0.1', path: '/' }
  })
}

const browser = await chromium.launch({ headless: true })
const guest = await browser.newPage()

console.log('storefront-1440 scrolled to goods')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, storefront)
await forceLight(guest)
await guest.getByRole('tab', { name: /Свечи|Кружки|Игрушки/ }).first().waitFor({ state: 'visible', timeout: 30000 })
const sweets = guest.getByRole('tab', { name: 'Свечи' }).first()
await sweets.click()
await settle(guest, 600)
await shot(guest, 'storefront-1440')

console.log('checkout-1440 slots')
await guest.getByRole('tab', { name: 'Все' }).click().catch(() => {})
await settle(guest, 300)
const add = guest.getByRole('button', { name: /^В корзину$/ }).first()
if (await add.count()) { await add.click(); await settle(guest, 400) }
await gotoReady(guest, checkout)
await forceLight(guest)
await guest.locator('[data-flower-checkout-editor], [class*="flowerCheckout"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.getByText(/Интервал|Бесплатно|₽/).first().waitFor({ state: 'visible', timeout: 15000 })
await shot(guest, 'checkout-1440')

const ownerContext = await browser.newContext()
await ownerContext.addCookies(staffCookies(ownerContext))
const owner = await ownerContext.newPage()

console.log('catalog-owner-1440 + dark')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, catalog)
await forceLight(owner)
await owner.getByRole('heading', { name: 'Товары' }).or(owner.locator('[data-flower-catalog]')).first().waitFor({ state: 'visible', timeout: 30000 })
await shot(owner, 'catalog-owner-1440')
await forceDark(owner)
await shot(owner, 'catalog-owner-1440-light')

console.log('delivery-settings owner app 1440 + dark + 390')
await forceLight(owner)
await gotoReady(owner, delivery)
await forceLight(owner)
await owner.locator('[data-flower-delivery-editor]').first().waitFor({ state: 'visible', timeout: 30000 })
await shot(owner, 'delivery-settings-1440')
await forceDark(owner)
await shot(owner, 'delivery-settings-1440-light')
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, delivery)
await forceLight(owner)
await owner.locator('[data-flower-delivery-editor]').first().waitFor({ state: 'visible', timeout: 20000 })
await shot(owner, 'delivery-settings-390')

console.log('sale-1440 dots')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, kassa)
await forceLight(owner)
await owner.locator('[data-flower-sale-hall]').first().waitFor({ state: 'visible', timeout: 30000 })
const search = owner.locator('[data-flower-sale-hall] input').first()
await search.fill('')
await settle(owner, 400)
// Prefer rows that show distinct colour dots (white / pink / red / kraft).
await search.fill('роза')
await settle(owner, 500)
await shot(owner, 'sale-1440')

await browser.close()
console.log('done')
