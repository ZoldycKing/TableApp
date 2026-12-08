#!/usr/bin/env node
/**
 * Flower client cabinet v2 polish shots.
 * Artifacts: flower-cab-v2-*.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-cab-v2')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const clientCookie = fixture.clientCookie
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const dates = fixture.accountDatesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const profile = (fixture.accountProfileUrl || fixture.accountDatesUrl).replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-cab-v2-${file}`))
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

  await setViewport(page, 1440, 900)
  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'orders-1440')

  await forceDark(page)
  await settle(page, 600)
  await shot(page, 'orders-1440-light')

  await forceLight(page)
  await gotoReady(page, dates)
  await page.waitForSelector('[data-flower-account-dates]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'dates-1440')

  await gotoReady(page, profile)
  await page.waitForSelector('[data-flower-account-profile]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'profile-1440')

  await setViewport(page, 390, 844)
  await gotoReady(page, orders)
  await forceLight(page)
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'orders-390')

  await gotoReady(page, dates)
  await page.waitForSelector('[data-flower-account-dates]', { timeout: 20000 })
  await settle(page, 800)
  await shot(page, 'dates-390')

  await context.close()
} finally {
  await browser.close()
}
