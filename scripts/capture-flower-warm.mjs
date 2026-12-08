#!/usr/bin/env node
/** Flower warm theme + Сегодня / Букет дня shots → flower-warm-*. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-warm')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const today = flower.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const prokatUrl = (prokat.urls?.staffDashboard || prokat.urls?.staffBookings || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const ownerCookie = flower.ownerCookie
const prokatCookie = prokat.cookies?.ownerStaff || prokat.cookies?.staff

async function settle(page, ms = 700) { await page.waitForTimeout(ms) }
async function gotoReady(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 1200)
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 600)
}
async function blur(page) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
}
async function shot(page, name) {
  await blur(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `flower-warm-${file}`))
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
function cookieParts(raw) {
  const [name, ...rest] = String(raw).split('=')
  return { name, value: rest.join('=') }
}

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const { name, value } = cookieParts(ownerCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoReady(page, today)
  await forceLight(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'today-1440')

  await forceDark(page)
  await settle(page, 500)
  await shot(page, 'today-1440-light')

  await forceLight(page)
  // Open bouquet modal from first soon-sell action (may be opacity 0 — force click)
  const bouquetBtn = page.locator('[aria-label="В букет дня"]').first()
  await bouquetBtn.evaluate(el => { el.style.opacity = '1' })
  await bouquetBtn.click({ force: true })
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 15000 })
  await settle(page, 900)
  await shot(page, 'bouquet-modal-1440')
  await page.keyboard.press('Escape').catch(() => {})
  await page.locator('[data-flower-day-bouquet]').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {})
  // Close via backdrop if still open
  const still = await page.locator('[data-flower-day-bouquet]').count()
  if (still) {
    await page.locator('[data-flower-day-bouquet]').evaluate(el => {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
  }

  await page.setViewportSize({ width: 390, height: 844 })
  await gotoReady(page, today)
  await forceLight(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'today-390')

  const bouquetBtnMobile = page.locator('[aria-label="В букет дня"]').first()
  await bouquetBtnMobile.click({ force: true })
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 15000 })
  await settle(page, 900)
  await shot(page, 'bouquet-sheet-390')

  await context.close()

  // Non-flower control (prokat) — prove theme scope didn't leak
  if (prokatUrl && prokatCookie) {
    const ctx2 = await browser.newContext()
    const pc = cookieParts(prokatCookie)
    await ctx2.addCookies([{ name: pc.name, value: pc.value, domain: '127.0.0.1', path: '/' }])
    const page2 = await ctx2.newPage()
    await page2.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page2, prokatUrl)
    await forceLight(page2)
    await settle(page2, 1000)
    await shot(page2, 'prokat-control-1440')
    await ctx2.close()
  } else {
    console.warn('skip prokat control — missing fixture url/cookie')
  }
} finally {
  await browser.close()
}
