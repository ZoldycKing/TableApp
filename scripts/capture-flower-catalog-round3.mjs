#!/usr/bin/env node
/** Round-3 review shots after delivery/checkout/art polish. Requires /tmp/flower-catalog.json and :3917. */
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

async function settle(page, ms = 700) { await page.waitForTimeout(ms) }
async function gotoReady(page, href) {
  await page.goto(href, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 900)
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 500)
}
async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page, 300)
}
async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page, 300)
}
async function shot(page, name) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  const path = join(outDir, `${name}.png`)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `${name}.png`))
  copyFileSync(path, join(artDir, `flower-catalog-${name}.png`))
  console.log('saved', name)
}
function staffCookies() {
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

console.log('storefront candles')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, storefront)
await forceLight(guest)
await guest.getByRole('tab', { name: 'Свечи' }).first().click()
await settle(guest, 600)
await shot(guest, 'storefront-1440')

console.log('checkout slots 1440 + 390')
await guest.getByRole('tab', { name: 'Все' }).click().catch(() => {})
await settle(guest, 300)
const add = guest.getByRole('button', { name: /^В корзину$/ }).first()
if (await add.count()) { await add.click(); await settle(guest, 400) }
await gotoReady(guest, checkout)
await forceLight(guest)
await guest.locator('[data-flower-checkout-editor]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.getByText(/Интервал|Бесплатно|₽|Уже недоступен|Мест нет/).first().waitFor({ state: 'visible', timeout: 15000 })
await shot(guest, 'checkout-1440')
await guest.setViewportSize({ width: 390, height: 844 })
await settle(guest, 500)
await shot(guest, 'checkout-390')

const ownerContext = await browser.newContext()
await ownerContext.addCookies(staffCookies())
const owner = await ownerContext.newPage()

console.log('delivery settings responsive + dark')
const deliveryViewports = [
  [360, 800, 'delivery-settings-360'],
  [390, 844, 'delivery-settings-390'],
  [768, 900, 'delivery-settings-768'],
  [1440, 900, 'delivery-settings-1440'],
  [1920, 1080, 'delivery-settings-1920'],
]
for (const [w, h, name] of deliveryViewports) {
  await owner.setViewportSize({ width: w, height: h })
  await gotoReady(owner, delivery)
  await forceLight(owner)
  await owner.locator('[data-flower-delivery-editor]').first().waitFor({ state: 'visible', timeout: 30000 })
  await shot(owner, name)
}
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, delivery)
await forceDark(owner)
await owner.locator('[data-flower-delivery-editor]').first().waitFor({ state: 'visible', timeout: 20000 })
await shot(owner, 'delivery-settings-1440-light')

console.log('catalog owner vase size check')
await forceLight(owner)
await gotoReady(owner, catalog)
await owner.locator('[data-flower-catalog]').first().waitFor({ state: 'visible', timeout: 20000 })
await owner.getByText(/Ваза/).first().scrollIntoViewIfNeeded().catch(() => {})
await settle(owner, 400)
await shot(owner, 'catalog-owner-1440')
await forceDark(owner)
await shot(owner, 'catalog-owner-1440-light')

await browser.close()
console.log('done')
