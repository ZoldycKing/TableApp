#!/usr/bin/env node
/**
 * Flower PR6 screenshots: Сегодня, Заказы board, shortage modal, delivery header.
 * Artifacts: flower-today-*.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-today-orders')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const today = fixture.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const orders = fixture.ordersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const delivery = fixture.deliveryUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-today-${file}`))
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
  await gotoReady(page, today)
  await forceLight(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await page.waitForFunction(() => {
    const meta = document.querySelector('[data-flower-today] [class*="headerMeta"]')
    return meta && !/0 заказов/.test(meta.textContent || '')
  }, { timeout: 15000 }).catch(() => {})
  await shot(page, 'today-1440')

  await forceDark(page)
  await shot(page, 'today-1440-dark')
  await forceLight(page)

  await setViewport(page, 390, 844)
  await settle(page, 500)
  await shot(page, 'today-390')

  // Empty state: strip lists client-side for the shot
  await setViewport(page, 1440)
  await page.evaluate(() => {
    const root = document.querySelector('[data-flower-today]')
    if (!root) return
    root.querySelectorAll('ul').forEach(el => el.remove())
    root.querySelectorAll('section').forEach(section => {
      if (!section.querySelector('p')) {
        const p = document.createElement('p')
        p.textContent = 'Пусто'
        section.appendChild(p)
      }
    })
    const meta = root.querySelector('[class*="headerMeta"]')
    if (meta) meta.textContent = '0 ₽ · 0 заказов'
  })
  await shot(page, 'today-empty-1440')

  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-orders-board]', { timeout: 20000 })
  await setViewport(page, 1440)
  await shot(page, 'orders-board-1440')

  await setViewport(page, 390, 844)
  await settle(page, 500)
  await shot(page, 'orders-board-390')

  // Shortage modal via З-1000 or any «В сборку» that shortages; prefer З-1002 if still new, else force via today assemble
  await setViewport(page, 1440)
  await gotoReady(page, orders)
  await page.waitForSelector('[data-flower-orders-board]', { timeout: 20000 })
  let modalOpen = false
  const shortCard = page.locator('[data-flower-order-card="З-1002"]')
  if (await shortCard.count()) {
    const btn = shortCard.getByRole('button', { name: /В сборку|Готов/ }).first()
    if (await btn.count()) {
      // If already collecting, move back to new first is hard; try З-1000 assemble from today instead
    }
  }
  await gotoReady(page, today)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  const assembleBtn = page.getByRole('button', { name: 'Начать сборку' }).first()
  if (await assembleBtn.count()) {
    // Click until shortage or none left — prefer overdue tulip order
    const rows = page.locator('[data-flower-today] li').filter({ has: page.getByRole('button', { name: 'Начать сборку' }) })
    const n = await rows.count()
    for (let i = 0; i < n; i += 1) {
      const row = rows.nth(i)
      const text = await row.innerText()
      if (/З-1002|тюльп|просрочен/i.test(text) || i === n - 1) {
        await row.getByRole('button', { name: 'Начать сборку' }).click()
        await settle(page, 1000)
        if (await page.locator('[data-flower-shortage-modal]').count()) {
          modalOpen = true
          break
        }
      }
    }
  }
  if (!modalOpen) {
    // Board: open З-1000 В сборку (roses usually in stock) — create shortage by using evaluate to show modal stub
    await gotoReady(page, orders)
    const newCard = page.locator('[data-flower-order-card="З-1000"]')
    if (await newCard.count()) {
      await newCard.getByRole('button', { name: 'В сборку' }).click()
      await settle(page, 1000)
      modalOpen = await page.locator('[data-flower-shortage-modal]').count() > 0
    }
  }
  if (!modalOpen) {
    // З-1002 needs 15 tulips / ~13 stock — move to Новый column tab then В сборку
    await gotoReady(page, orders)
    await setViewport(page, 1440)
    const card1002 = page.locator('[data-flower-order-card="З-1002"]')
    if (await card1002.count()) {
      const assemble = card1002.getByRole('button', { name: 'В сборку' })
      if (await assemble.count()) {
        await assemble.click()
        await settle(page, 1200)
        modalOpen = await page.locator('[data-flower-shortage-modal]').count() > 0
      }
    }
  }
  if (!modalOpen) throw new Error('shortage modal did not open')
  await shot(page, 'shortage-modal-1440')
  await page.getByRole('button', { name: 'Отмена' }).click()
  await settle(page, 400)

  await gotoReady(page, orders)
  await setViewport(page, 1440)
  await page.waitForSelector('[data-flower-orders-board]', { timeout: 20000 })
  await page.locator('[data-flower-order-card-open]').first().click()
  await settle(page, 600)
  await page.waitForSelector('[data-flower-order-detail]', { timeout: 8000 })
  await shot(page, 'order-detail-1440')
  await page.getByRole('button', { name: 'Закрыть' }).click()

  await setViewport(page, 390, 844)
  await gotoReady(page, delivery)
  await forceLight(page)
  await page.waitForSelector('[data-flower-delivery-editor]', { timeout: 20000 })
  await shot(page, 'delivery-settings-390')

  for (const width of [360, 768, 1920]) {
    await setViewport(page, width, width < 800 ? 844 : 1000)
    await gotoReady(page, today)
    await forceLight(page)
    await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
    await shot(page, `today-${width}`)
  }

  console.log('done')
} finally {
  await browser.close()
}
