#!/usr/bin/env node
/**
 * Bouquet-any shots: day builder picker + client photo wording.
 * Artifacts: bouquet-any-*.
 *
 * Expects /tmp/flower-bouquet-any.json from flower-bouquet-any.visual-setup.db.test.ts.
 * Re-runs that setup once mid-script so the photo token can be approved after a change request.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-bouquet-any')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

function loadFixture() {
  return JSON.parse(readFileSync('/tmp/flower-bouquet-any.json', 'utf8'))
}

function rerunVisualSetup() {
  const result = spawnSync(
    'pnpm',
    ['exec', 'vitest', 'run', 'apps/web/src/lib/templates/flower-bouquet-any.visual-setup.db.test.ts'],
    { cwd: process.cwd(), stdio: 'inherit', env: process.env },
  )
  if (result.status !== 0) throw new Error('visual setup failed')
}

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
  copyFileSync(path, join(artDir, `bouquet-any-${file}`))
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

async function openDayBuilder(page) {
  const dayBtn = page.getByRole('button', { name: 'В букет дня' }).first()
  await dayBtn.waitFor({ timeout: 15000 })
  await dayBtn.click()
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 12000 })
  await settle(page, 900)
}

function urls(fixture) {
  return {
    cookie: fixture.ownerCookie,
    today: fixture.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE),
    orders: fixture.ordersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE),
    photo: fixture.photoUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE),
  }
}

async function withAuthedPage(fixture, run) {
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext()
  const { cookie } = urls(fixture)
  await context.addCookies([{
    name: cookie.split('=')[0],
    value: cookie.split('=').slice(1).join('='),
    domain: '127.0.0.1',
    path: '/',
  }])
  const page = await context.newPage()
  try {
    await run(page, urls(fixture))
  } finally {
    await browser.close()
  }
}

console.log('seeding flower-bouquet-any fixture…')
rerunVisualSetup()
let fixture = loadFixture()

await withAuthedPage(fixture, async (page, u) => {
  await setViewport(page, 1440)
  await gotoReady(page, u.today)
  await forceLight(page)
  await openDayBuilder(page)
  await shot(page, 'builder-1440')

  await page.getByRole('button', { name: 'Добавить цветок' }).first().click()
  await page.waitForSelector('[data-flower-stock-picker]', { timeout: 10000 })
  await settle(page, 800)
  await shot(page, 'picker-open-1440')
  await page.evaluate(() => {
    const list = document.querySelector('[data-flower-stock-picker] ul')
    if (list instanceof HTMLElement) list.scrollTop = list.scrollHeight
  })
  await settle(page, 400)
  await shot(page, 'picker-open-1440-scrolled')
  await page.locator('[data-flower-stock-picker-dismiss]').click({ force: true }).catch(() => {})
  await page.waitForSelector('[data-flower-stock-picker]', { state: 'detached', timeout: 8000 }).catch(() => {})
  await settle(page, 400)

  await setViewport(page, 390, 844)
  await settle(page, 500)
  if (!(await page.locator('[data-flower-day-bouquet]').count())) await openDayBuilder(page)
  await shot(page, 'builder-390')
  await page.getByRole('button', { name: 'Добавить цветок' }).first().click()
  await page.waitForSelector('[data-flower-stock-picker]', { timeout: 10000 })
  await settle(page, 700)
  await shot(page, 'picker-open-390')
  await page.locator('[data-flower-stock-picker-dismiss]').click({ force: true }).catch(() => {})
  await page.waitForSelector('[data-flower-stock-picker]', { state: 'detached', timeout: 8000 }).catch(() => {})
  await settle(page, 300)

  await setViewport(page, 1440)
  await settle(page, 400)
  if (!(await page.locator('[data-flower-day-bouquet]').count())) await openDayBuilder(page)
  await forceDark(page)
  await shot(page, 'builder-1440-light')
  await forceLight(page)
  await page.keyboard.press('Escape').catch(() => {})
  await settle(page, 300)

  await setViewport(page, 390, 844)
  await gotoReady(page, u.photo)
  await forceLight(page)
  await page.getByRole('button', { name: 'Хочу изменить' }).click()
  await page.waitForSelector('[data-flower-photo-change-form]', { timeout: 8000 })
  await settle(page, 500)
  await shot(page, 'photo-change-form-390')
  await page.getByLabel('Что поменять?').fill('Добавьте больше эвкалипта, пожалуйста')
  await page.getByRole('button', { name: 'Отправить' }).click()
  await page.waitForSelector('[data-flower-photo-done="change"]', { timeout: 12000 })
  await settle(page, 700)
  await shot(page, 'photo-change-sent-390')

  await setViewport(page, 1440)
  await gotoReady(page, u.orders)
  await forceLight(page)
  const targetNumber = fixture.orderNumber || 'З-1001'
  const card = page.locator(`[data-flower-order-card="${targetNumber}"]`)
  await card.waitFor({ timeout: 12000 })
  await card.locator('[data-flower-order-card-open]').click()
  await page.waitForSelector('[data-flower-order-detail]', { timeout: 10000 })
  await page.waitForSelector('[data-flower-photo-comment]', { timeout: 8000 })
  await settle(page, 800)
  await shot(page, 'order-change-request-1440')
})

console.log('re-seeding photo token for approved shot…')
rerunVisualSetup()
fixture = loadFixture()

await withAuthedPage(fixture, async (page, u) => {
  await setViewport(page, 390, 844)
  await gotoReady(page, u.photo)
  await forceLight(page)
  await page.getByRole('button', { name: 'Всё отлично' }).click()
  await page.waitForSelector('[data-flower-photo-done="approved"]', { timeout: 12000 })
  await settle(page, 700)
  await shot(page, 'photo-approved-390')
})

console.log('done')
