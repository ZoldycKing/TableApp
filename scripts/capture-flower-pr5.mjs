#!/usr/bin/env node
/**
 * Flower PR5 review screenshots: storefront, checkout, success, owner orders, kassa leftovers.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr5.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-shop-pr5')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const checkout = fixture.checkoutUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const orders = fixture.ordersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const kassa = fixture.kassaUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const bouquets = (fixture.bouquetsUrl || `${fixture.homeUrl}?screen=scr_9eiq3r27efna5j9i`)
  .replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-pr5-${file}`))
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

async function addFirstBouquets(page, count = 2) {
  const buttons = page.getByRole('button', { name: /^В корзину$/ })
  await buttons.first().waitFor({ state: 'visible', timeout: 20000 })
  const n = Math.min(count, await buttons.count())
  for (let i = 0; i < n; i += 1) {
    await buttons.nth(i).click()
    await settle(page, 280)
  }
}

async function openBouquetEditor(page) {
  const trigger = page.locator('[class*="purchaseToolbarEnd"] button, [class*="headerActions"] button').filter({ hasText: /Новый букет/ }).first()
  await trigger.waitFor({ state: 'visible', timeout: 15000 })
  await trigger.click()
  await settle(page, 500)
  const dialog = page.locator('[role="dialog"]').filter({ hasText: /Название|Состав|Новый букет/ }).first()
  await dialog.waitFor({ state: 'visible', timeout: 10000 })
  return dialog
}

async function fillComposition(dialog, page, count = 3) {
  await dialog.getByPlaceholder(/Классика|Например/).fill('Демо букет PR5')
  for (let i = 0; i < count; i += 1) {
    const add = dialog.getByRole('button', { name: /Добавить позицию/ }).first()
    await add.click()
    await settle(page, 500)
    const pick = dialog.locator('button[class*="purchasePick"]:not([disabled])').first()
    await pick.waitFor({ state: 'visible', timeout: 10000 })
    await pick.click()
    await settle(page, 400)
  }
}

const browser = await chromium.launch({ headless: true })
const guestContext = await browser.newContext()
const guest = await guestContext.newPage()

console.log('storefront 1440 light + dark (guest client)')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, storefront)
await forceLight(guest)
await guest.locator('[data-flower-client-header], [class*="flowerClientHeader"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.locator('[class*="flowerStorefrontChip"]').first().waitFor({ state: 'visible', timeout: 30000 })
await guest.getByRole('button', { name: /^В корзину$/ }).first().waitFor({ state: 'visible', timeout: 30000 })
await shot(guest, 'storefront-1440')
await forceDark(guest)
await shot(guest, 'storefront-1440-light')
await forceLight(guest)

console.log('bouquet detail 1440')
const cardTitle = guest.locator('[class*="flowerStorefrontCardTitle"]').first()
if (await cardTitle.count()) {
  await cardTitle.click()
} else {
  await guest.locator('[class*="flowerStorefrontCard"]').first().click()
}
await settle(guest)
await guest.locator('[class*="flowerStorefrontModal"], [role="dialog"]').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
await shot(guest, 'bouquet-detail-1440')
const close = guest.getByRole('button', { name: /Закрыть|Close/i }).first()
if (await close.isVisible().catch(() => false)) await close.click()
await guest.keyboard.press('Escape').catch(() => {})
await settle(guest)

console.log('cart drawer 1440')
await addFirstBouquets(guest, 2)
await settle(guest)
const cartPill = guest.locator('[data-flower-cart-open]').first()
await cartPill.waitFor({ state: 'visible', timeout: 10000 })
await cartPill.click()
await settle(guest, 600)
await guest.locator('[class*="flowerStorefrontDrawer"]').first().waitFor({ state: 'visible', timeout: 10000 })
await shot(guest, 'cart-drawer-1440')
await guest.keyboard.press('Escape').catch(() => {})
await settle(guest, 300)

console.log('storefront 390 with cart bar')
await guest.setViewportSize({ width: 390, height: 844 })
await gotoReady(guest, storefront)
await forceLight(guest)
await addFirstBouquets(guest, 2)
await settle(guest)
await guest.locator('[class*="flowerStorefrontSticky"], [data-flower-storefront-bar]').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
await shot(guest, 'storefront-390-cart')

console.log('checkout 1440 recipient + slot + card + payment (full page)')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, checkout)
await forceLight(guest)
const emptyHint = await guest.getByText(/Добавьте букет|корзин пуст|Пусто/i).first().isVisible().catch(() => false)
if (emptyHint || !(await guest.getByRole('button', { name: /Оформить заказ/i }).first().isVisible().catch(() => false))) {
  await gotoReady(guest, storefront)
  await addFirstBouquets(guest, 2)
  await gotoReady(guest, checkout)
}
const checkoutRoot = guest.locator('[data-flower-checkout-editor]').first()
await checkoutRoot.waitFor({ state: 'visible', timeout: 30000 })
const formCol = guest.locator('[class*="flowerCheckoutForm"]').first()
await formCol.evaluate(el => el.scrollIntoView({ block: 'start' })).catch(() => {})
const delivery = formCol.getByRole('radio', { name: 'Доставка' })
if ((await delivery.getAttribute('aria-checked')) !== 'true') {
  await delivery.click({ force: true })
}
await settle(guest, 200)
await formCol.getByRole('switch', { name: /Получатель — другой человек/i }).click({ force: true })
await settle(guest, 200)
await formCol.getByRole('radio', { name: '12–14' }).click({ force: true })
await formCol.getByLabel(/^Имя/).first().fill('Мария')
await formCol.getByLabel(/^Телефон/).first().fill('+7 900 111-22-33')
await formCol.getByLabel(/Имя получателя/i).first().fill('Ирина')
await formCol.getByLabel(/Телефон получателя/i).first().fill('+7 900 222-33-44')
await formCol.getByLabel(/^Адрес/).first().fill('Москва, ул. Цветочная, 3')
await formCol.locator('#flower-card-text').fill('С днём рождения! Пусть этот день будет светлым.')
await formCol.getByRole('radio', { name: /При получении/i }).click({ force: true })
await settle(guest)
await shot(guest, 'checkout-1440', { fullPage: true })

console.log('checkout 390')
await guest.setViewportSize({ width: 390, height: 844 })
await gotoReady(guest, checkout)
await forceLight(guest)
await guest.getByRole('button', { name: /Оформить/i }).first().waitFor({ state: 'visible', timeout: 15000 }).catch(() => {})
await shot(guest, 'checkout-390')

// Owner shots before submitting a test order so Заказы shows only seed data.
const ownerContext = await browser.newContext()
const [name, value] = cookie.split('=')
await ownerContext.addCookies([{ name, value, url: BASE }])
const owner = await ownerContext.newPage()

console.log('owner Заказы 1440')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, orders)
await forceLight(owner)
await owner.getByText(/Заказы|Новый|З-/i).first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => {})
await shot(owner, 'orders-1440')

const stock = (fixture.stockUrl || `${fixture.homeUrl}?screen=scr_kqxf5pmrb88lvro6`)
  .replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
console.log('Склад цветка 1440 light + dark + 390')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, stock)
await forceLight(owner)
await owner.getByText(/Склад цветка|Остаток|Себестоимость/i).first().waitFor({ state: 'visible', timeout: 20000 })
await shot(owner, 'stock-1440')
await forceDark(owner)
await shot(owner, 'stock-1440-light')
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, stock)
await forceLight(owner)
await shot(owner, 'stock-390')

const priemka = (fixture.priemkaUrl || `${fixture.homeUrl}?screen=scr_t6o7mlm48tv0ijko`)
  .replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
console.log('Приёмка form 1440 light + dark + 390')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, priemka)
await forceLight(owner)
await owner.getByText(/Позиции|Дата|Поставщик/i).first().waitFor({ state: 'visible', timeout: 20000 })
for (let i = 0; i < 3; i += 1) {
  await owner.getByRole('button', { name: /Добавить позицию/ }).first().click()
  await settle(owner, 450)
  await owner.locator('button[class*="purchasePick"]:not([disabled])').first().click()
  await settle(owner, 350)
}
await shot(owner, 'priemka-1440')
await forceDark(owner)
await shot(owner, 'priemka-1440-light')
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, priemka)
await forceLight(owner)
for (let i = 0; i < 2; i += 1) {
  await owner.getByRole('button', { name: /Добавить позицию/ }).first().click()
  await settle(owner, 450)
  await owner.locator('button[class*="purchasePick"]:not([disabled])').first().click()
  await settle(owner, 350)
}
await shot(owner, 'priemka-390')

console.log('Касса empty 1440')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, kassa)
await forceLight(owner)
await owner.getByText(/Нажмите на цветок|Касса|Продать/i).first().waitFor({ state: 'visible', timeout: 20000 })
await shot(owner, 'kassa-empty-1440')

console.log('Букеты editor 1440 light + dark + 390')
await owner.setViewportSize({ width: 1440, height: 900 })
await gotoReady(owner, bouquets)
await forceLight(owner)
{
  const dialog = await openBouquetEditor(owner)
  await fillComposition(dialog, owner, 3)
  await settle(owner, 400)
  await dialog.locator('[class*="flowerBouquetLine"]').first().scrollIntoViewIfNeeded()
  await settle(owner, 200)
  console.log('editor lines', await dialog.locator('[class*="flowerBouquetLine"]').count())
  await shot(owner, 'editor-1440')
  await forceDark(owner)
  await settle(owner, 300)
  await shot(owner, 'editor-1440-light')
  await owner.keyboard.press('Escape')
  await settle(owner, 300)
}
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, bouquets)
await forceLight(owner)
{
  const dialog = await openBouquetEditor(owner)
  await fillComposition(dialog, owner, 3)
  await settle(owner, 400)
  await dialog.evaluate(node => {
    const body = node.querySelector('[class*="orderActionBody"]') || node
    if (body instanceof HTMLElement) body.scrollTop = 0
  })
  await dialog.locator('[class*="flowerBouquetLine"]').first().scrollIntoViewIfNeeded()
  await settle(owner, 200)
  await shot(owner, 'editor-390')
  await owner.keyboard.press('Escape')
  await settle(owner, 300)
}

console.log('Касса 390 sheet')
await owner.setViewportSize({ width: 390, height: 844 })
await gotoReady(owner, kassa)
await forceLight(owner)
const tile = owner.locator('button[data-flower-kassa-tile]:not([disabled]), button[class*="flowerKassaTile"]:not([disabled])').first()
await tile.waitFor({ state: 'visible', timeout: 15000 })
await tile.click()
await settle(owner, 400)
const openSheet = owner.locator('[class*="flowerKassaMobileBarMain"]').first()
if (await openSheet.isVisible().catch(() => false)) await openSheet.click()
await settle(owner, 500)
await owner.locator('[class*="flowerKassaSheet"], [class*="flowerKassaPricingRow"]').first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
await shot(owner, 'kassa-390-sheet')
await ownerContext.close()

console.log('submit order → success 1440')
await guest.setViewportSize({ width: 1440, height: 900 })
await gotoReady(guest, checkout)
await forceLight(guest)
{
  const formCol = guest.locator('[class*="flowerCheckoutForm"]').first()
  await formCol.getByRole('radio', { name: 'Доставка' }).click({ force: true }).catch(() => {})
  await formCol.getByRole('radio', { name: '12–14' }).click({ force: true }).catch(() => {})
  await formCol.getByLabel(/^Имя/).first().fill('Мария').catch(() => {})
  await formCol.getByLabel(/^Телефон/).first().fill('+7 900 111-22-33').catch(() => {})
  await formCol.getByLabel(/^Адрес/).first().fill('Москва, ул. Цветочная, 3').catch(() => {})
  await formCol.getByRole('radio', { name: /При получении/i }).click({ force: true }).catch(() => {})
}
await guest.locator('[class*="flowerCheckoutSubmitDesktop"]').first().click({ force: true })
await settle(guest, 2000)
await guest.locator('[data-flower-order-success], [class*="flowerOrderSuccess"]').first().waitFor({ state: 'visible', timeout: 45000 })
await shot(guest, 'success-1440')

await guestContext.close()
await browser.close()
console.log('done', outDir)
