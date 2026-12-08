#!/usr/bin/env node
/**
 * Flower PR7b screenshots: photo confirm, day bouquet, storefront filters.
 * Artifacts: flower-extras-*.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr7b.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-extras')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const orders = fixture.ordersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const today = fixture.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const bouquets = fixture.bouquetsUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const delivery = (fixture.deliveryUrl || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const photo = fixture.photoUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

async function settle(page, ms = 700) {
  await page.waitForTimeout(ms)
}

async function gotoReady(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 1200)
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 600)
}

async function blur(page) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
}

async function shot(page, name, { fullPage = false } = {}) {
  await blur(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage })
  copyFileSync(path, join(artDir, `flower-extras-${file}`))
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

async function setViewport(page, width, height = 900) {
  await page.setViewportSize({ width, height })
  await settle(page, 400)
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

try {
  await setViewport(page, 1440)
  await gotoReady(page, orders)
  await forceLight(page)
  const orderPhotoCard = page.locator('[data-flower-order-card="З-1001"]')
  if (await orderPhotoCard.count()) {
    await orderPhotoCard.locator('[data-flower-order-card-open]').click()
    await page.waitForSelector('[data-flower-order-detail]', { timeout: 8000 })
    await settle(page, 700)
    await shot(page, 'order-photo-1440')
    await setViewport(page, 390, 844)
    await settle(page, 500)
    await shot(page, 'order-photo-390')
    await setViewport(page, 1440)
    await settle(page, 400)
    const close = page.locator('[data-flower-order-detail]').getByRole('button', { name: 'Закрыть' })
    if (await close.count()) await close.click()
    else await page.keyboard.press('Escape').catch(() => {})
    await settle(page, 600)
  } else {
    console.warn('З-1001 card missing; skipping order-photo shots')
  }
  await shot(page, 'board-photo-status-1440')
  await shot(page, 'orders-board-1440')
  await setViewport(page, 1024, 900)
  await settle(page, 500)
  await shot(page, 'orders-board-1024')
  await setViewport(page, 390, 844)
  await settle(page, 500)
  await shot(page, 'orders-board-390')
  await setViewport(page, 1440)

  await gotoReady(page, photo)
  await forceLight(page)
  await shot(page, 'photo-confirm-1440')
  await setViewport(page, 390, 844)
  await settle(page, 500)
  await shot(page, 'photo-confirm-390')
  const confirmBtn = page.getByRole('button', { name: 'Всё отлично' })
  if (await confirmBtn.count()) {
    await confirmBtn.click()
    await settle(page, 1000)
    await page.waitForSelector('[data-flower-photo-done]', { timeout: 10000 }).catch(() => {})
    await settle(page, 400)
    await shot(page, 'photo-confirm-done-390')
  }

  await setViewport(page, 1440)
  await gotoReady(page, today)
  await forceLight(page)
  await shot(page, 'today-1440')
  await setViewport(page, 1024, 900)
  await settle(page, 500)
  await shot(page, 'today-1024')
  if (delivery) {
    await setViewport(page, 1440)
    await gotoReady(page, delivery)
    await forceLight(page)
    await shot(page, 'delivery-settings-1440')
    await setViewport(page, 390, 844)
    await settle(page, 500)
    await shot(page, 'delivery-settings-390')
  }
  await setViewport(page, 1440)
  await gotoReady(page, today)
  await forceLight(page)
  const dayBtn = page.getByRole('button', { name: 'В букет дня' }).first()
  if (await dayBtn.count()) {
    await dayBtn.click()
    await settle(page, 900)
  }
  await shot(page, 'bouquet-of-day-builder-1440')
  await page.keyboard.press('Escape').catch(() => {})
  await page.mouse.click(8, 8).catch(() => {})
  await settle(page, 400)

  await gotoReady(page, storefront)
  await forceLight(page)
  await shot(page, 'storefront-1440')
  const price = page.locator('[data-flower-price-filter]').first()
  if (await price.count()) {
    await price.click()
    await settle(page, 500)
    await shot(page, 'price-filter-1440')
    await page.keyboard.press('Escape').catch(() => {})
    await page.mouse.click(8, 8).catch(() => {})
    await settle(page, 300)
  }
  await forceDark(page)
  await shot(page, 'storefront-1440-light')
  await forceLight(page)
  await setViewport(page, 390, 844)
  await settle(page, 500)
  // Ensure price menu closed at phone width before the clean storefront shot.
  await page.keyboard.press('Escape').catch(() => {})
  await page.mouse.click(8, 8).catch(() => {})
  await settle(page, 300)
  await shot(page, 'storefront-390')

  await setViewport(page, 1440)
  await gotoReady(page, bouquets)
  await forceLight(page)
  const add = page.getByRole('button', { name: /Новый букет|Добавить|Создать/ }).first()
  if (await add.count()) {
    await add.click()
    await settle(page, 1000)
  }
  await shot(page, 'bouquet-editor-occasions-1440')
} finally {
  await browser.close()
}
