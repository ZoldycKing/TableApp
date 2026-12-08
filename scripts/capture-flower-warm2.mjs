#!/usr/bin/env node
/** Flower warm theme round-2 shots → flower-warm2-*. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-warm2')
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
  copyFileSync(path, join(artDir, `flower-warm2-${file}`))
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
async function scrollSoonIntoView(page) {
  const heading = page.locator('#flower-soon-heading')
  await heading.waitFor({ timeout: 15000 })
  await page.evaluate(() => {
    const heading = document.getElementById('flower-soon-heading')
    const section = heading?.closest('section') || heading
    const row = section?.querySelector('li') || heading
    const target = row || heading
    if (!target) return
    // Prefer the app frame body scroller when present.
    const scroller = document.querySelector('[data-app-frame] [class*="body"]')
      || document.querySelector('[data-layout="list"]')
      || document.scrollingElement
    const rect = target.getBoundingClientRect()
    if (scroller && scroller !== document.scrollingElement && scroller !== document.documentElement) {
      const sRect = scroller.getBoundingClientRect()
      scroller.scrollTop += rect.top - sRect.top - 48
    } else {
      target.scrollIntoView({ block: 'start', inline: 'nearest' })
      window.scrollBy(0, -48)
    }
  })
  await settle(page, 600)
}

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const { name, value } = cookieParts(ownerCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoReady(page, today)
  await forceDark(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'today-1440-light')

  await forceLight(page)
  await scrollSoonIntoView(page)
  await shot(page, 'soon-sell-1440')

  // Bouquet sheet at 390
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoReady(page, today)
  await forceLight(page)
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await settle(page, 700)
  await shot(page, 'today-390')

  await scrollSoonIntoView(page)
  await shot(page, 'soon-sell-390')

  const bouquetBtn = page.locator('[aria-label="В букет дня"]').first()
  await bouquetBtn.click({ force: true })
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 15000 })
  await settle(page, 900)
  await shot(page, 'bouquet-sheet-390')

  await context.close()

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
  }
} finally {
  await browser.close()
}
