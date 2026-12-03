#!/usr/bin/env node
/**
 * Day-bouquet any-stock picker shots.
 * Artifacts: bouquet-any-*.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-bouquet-any.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-bouquet-any')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const today = fixture.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
    document.documentElement.setAttribute('data-theme', 'dark')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'dark'))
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
  await openDayBuilder(page)
  await shot(page, 'builder-1440')

  const add = page.getByRole('button', { name: 'Добавить цветок' }).first()
  await add.click()
  await page.waitForSelector('[data-flower-stock-picker]', { timeout: 10000 })
  await settle(page, 800)
  await shot(page, 'picker-open-1440')
  await page.locator('[data-flower-stock-picker]').getByRole('button', { name: 'Закрыть' }).click()
  await page.waitForSelector('[data-flower-stock-picker]', { state: 'detached', timeout: 8000 })
  await settle(page, 500)

  await setViewport(page, 390, 844)
  await settle(page, 500)
  if (!(await page.locator('[data-flower-day-bouquet]').count())) {
    await openDayBuilder(page)
  }
  // Ensure picker is closed for the clean phone builder shot.
  if (await page.locator('[data-flower-stock-picker]').count()) {
    await page.keyboard.press('Escape')
    await settle(page, 400)
  }
  await shot(page, 'builder-390')

  await setViewport(page, 1440)
  await settle(page, 400)
  if (!(await page.locator('[data-flower-day-bouquet]').count())) {
    await openDayBuilder(page)
  }
  if (await page.locator('[data-flower-stock-picker]').count()) {
    await page.keyboard.press('Escape')
    await settle(page, 400)
  }
  await forceDark(page)
  await shot(page, 'builder-1440-dark')
} finally {
  await browser.close()
}
