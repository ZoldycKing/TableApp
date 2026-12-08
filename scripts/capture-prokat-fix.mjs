#!/usr/bin/env node
/** Prokat Сегодня Срочно date/title fix shots → prokat-fix-*. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/prokat-fix')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const todayUrl = (prokat.urls?.staffDashboard || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const cookie = prokat.cookies?.ownerStaff || prokat.cookies?.staff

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
  copyFileSync(path, join(artDir, `prokat-fix-${file}`))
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

if (!todayUrl || !cookie) {
  console.error('Missing prokat dashboard url or cookie in /tmp/prokat-runtime.json')
  process.exit(1)
}

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const { name, value } = cookieParts(cookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoReady(page, todayUrl)
  await forceLight(page)
  await page.waitForSelector('[data-prokat-screen="today"]', { timeout: 20000 })
  // Scroll to Срочно if needed
  await page.locator('text=Срочно').first().scrollIntoViewIfNeeded().catch(() => {})
  await settle(page, 600)
  await shot(page, 'urgent-1440')

  await forceDark(page)
  await settle(page, 500)
  await shot(page, 'urgent-1440-light')

  await forceLight(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await gotoReady(page, todayUrl)
  await forceLight(page)
  await page.waitForSelector('[data-prokat-screen="today"]', { timeout: 20000 })
  await page.locator('text=Срочно').first().scrollIntoViewIfNeeded().catch(() => {})
  await settle(page, 700)
  await shot(page, 'urgent-390')

  await context.close()
} finally {
  await browser.close()
}
