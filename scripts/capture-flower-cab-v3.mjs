#!/usr/bin/env node
/** Flower cabinet round-3 polish shots → flower-cab-v3-*. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-cab-v3')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const clientCookie = fixture.clientCookie
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const dates = fixture.accountDatesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const profile = (fixture.accountProfileUrl || fixture.accountDatesUrl).replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-cab-v3-${file}`))
  console.log('saved', file)
}
async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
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
  const { name, value } = cookieParts(clientCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'orders-1440')

  await gotoReady(page, profile)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-profile]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'profile-1440')

  await gotoReady(page, dates)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-dates]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'dates-1440')

  await page.setViewportSize({ width: 390, height: 844 })
  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'orders-390')

  await page.setViewportSize({ width: 360, height: 800 })
  await gotoReady(page, storefront)
  await forceLight(page)
  // Use cabinet header: navigate via orders so flower cabinet chrome is visible
  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-cabinet-brand]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'header-360')

  await context.close()
} finally {
  await browser.close()
}
