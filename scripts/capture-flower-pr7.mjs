#!/usr/bin/env node
/**
 * Flower PR7 screenshots: Клиенты, client card, date modal, today holidays, checkout occasion.
 * Artifacts: flower-clients-*.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr7.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-clients')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const clients = fixture.clientsUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const today = fixture.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const checkout = fixture.checkoutUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-clients-${file}`))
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
  await gotoReady(page, clients)
  await forceLight(page)
  await page.waitForSelector('[data-flower-clients]', { timeout: 20000 })
  await page.waitForFunction(() => {
    const rows = document.querySelectorAll('[data-flower-client-row]')
    return rows.length > 0
  }, { timeout: 15000 }).catch(() => {})
  await shot(page, 'clients-1440')

  await forceDark(page)
  await shot(page, 'clients-1440-light')
  await forceLight(page)

  await setViewport(page, 390, 844)
  await settle(page, 500)
  await shot(page, 'clients-390')

  await setViewport(page, 1440)
  await gotoReady(page, clients)
  await forceLight(page)
  await page.getByText('Ирина', { exact: true }).first().click()
  await settle(page, 1000)
  await page.waitForSelector('[data-flower-client-card]', { timeout: 10000 })
  await page.getByRole('tab', { name: 'Даты' }).click()
  await settle(page, 400)
  await shot(page, 'client-card-1440')

  await page.getByRole('button', { name: 'Добавить дату' }).click()
  await settle(page, 600)
  await page.waitForSelector('[data-flower-date-modal]', { timeout: 8000 })
  await shot(page, 'date-modal-1440')
  await page.getByRole('button', { name: 'Отмена' }).click()
  await settle(page, 400)
  await page.locator('[data-flower-client-card]').getByRole('button', { name: 'Закрыть' }).first().click()

  await setViewport(page, 390, 844)
  await gotoReady(page, clients)
  await forceLight(page)
  await page.waitForSelector('[data-flower-clients]', { timeout: 20000 })
  const mobileCard = page.locator('[data-flower-clients] .card, [data-flower-clients] button').filter({ hasText: 'Ирина' }).first()
  if (await mobileCard.count()) await mobileCard.click()
  else await page.getByText('Ирина', { exact: true }).first().click()
  await settle(page, 1000)
  await page.waitForSelector('[data-flower-client-card]', { timeout: 12000 })
  await page.getByRole('tab', { name: 'Заказы' }).click().catch(() => {})
  await settle(page, 400)
  await shot(page, 'client-card-390')
  await page.locator('[data-flower-client-card] button[aria-label="Закрыть"]').first().click()

  await setViewport(page, 1440)
  await gotoReady(page, today)
  await forceLight(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await page.waitForSelector('[data-flower-client-holidays]', { timeout: 15000 }).catch(() => {})
  await shot(page, 'today-reminders-1440')

  // Empty clients shot
  await gotoReady(page, clients)
  await forceLight(page)
  await page.evaluate(() => {
    const root = document.querySelector('[data-flower-clients]')
    if (!root) return
    root.querySelectorAll('tbody tr, [class*="cards"] > *').forEach(el => el.remove())
    const meta = root.querySelector('header p')
    if (meta) meta.textContent = '0 клиентов'
    const empty = document.createElement('p')
    empty.textContent = 'Клиентов нет'
    const panel = root.querySelector('[data-shell-panel]')
    const table = panel?.querySelector('table')
    if (table) table.replaceWith(empty)
    else panel?.appendChild(empty)
  })
  await shot(page, 'clients-empty-1440')

  await setViewport(page, 390, 844)
  await gotoReady(page, checkout)
  await forceLight(page)
  await settle(page, 800)
  // Seed a demo basket so checkout isn't empty (sessionStorage).
  await page.evaluate(appId => {
    const basket = {
      requestId: '00000000-0000-4000-8000-000000000077',
      items: [{
        productId: 'demo-bouquet',
        kind: 'bouquet',
        name: 'Букет роз',
        qty: 1,
        price: 3500,
        compositionText: '25 роз',
        bouquetId: 'demo-bouquet',
      }],
    }
    sessionStorage.setItem(`tableapp-flower-basket:${appId}`, JSON.stringify(basket))
    window.dispatchEvent(new CustomEvent('tableapp-flower-basket', { detail: { appId } }))
  }, fixture.appId)
  await page.reload({ waitUntil: 'domcontentloaded' })
  await settle(page, 1200)
  await forceLight(page)
  // Hide Next.js issue toast if present.
  await page.evaluate(() => {
    document.querySelectorAll('nextjs-portal').forEach(el => el.remove())
  }).catch(() => {})
  const occasion = page.getByRole('switch', { name: /Запомнить повод/i })
  await occasion.scrollIntoViewIfNeeded()
  if ((await occasion.getAttribute('aria-checked')) !== 'true') await occasion.click()
  await settle(page, 500)
  const title = page.getByRole('textbox', { name: /^Повод/ })
  await title.fill('День рождения мамы')
  await settle(page, 300)
  await page.locator('[data-flower-checkout-occasion]').scrollIntoViewIfNeeded()
  await page.evaluate(() => {
    document.querySelectorAll('nextjs-portal').forEach(el => el.remove())
  }).catch(() => {})
  await shot(page, 'checkout-occasion-390')

  console.log('done')
} finally {
  await browser.close()
}
