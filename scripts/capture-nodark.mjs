#!/usr/bin/env node
/** Light-only product shots with OS colorScheme=dark → nodark-*. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const account = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const catalog = JSON.parse(readFileSync('/tmp/flower-catalog.json', 'utf8'))
const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/nodark')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const rewrite = (url) => String(url || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const today = rewrite(flower.todayUrl)
const clientOrders = rewrite(account.accountOrdersUrl)
const storefront = rewrite(account.storefrontUrl)
const shopCatalog = rewrite(catalog.catalogUrl)
const prokatToday = rewrite(prokat.urls?.staffDashboard || prokat.urls?.staffBookings)

function cookieParts(raw) {
  const [name, ...rest] = String(raw).split('=')
  return { name, value: rest.join('=') }
}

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
  copyFileSync(path, join(artDir, `nodark-${file}`))
  console.log('saved', `nodark-${file}`)
}

async function assertStaysLight(page, label) {
  const info = await page.evaluate(() => {
    const root = document.documentElement
    const schemeEl = document.querySelector('[data-scheme]')
    const cs = getComputedStyle(root)
    return {
      colorScheme: root.style.colorScheme || cs.colorScheme,
      dataTheme: root.getAttribute('data-theme'),
      dataScheme: schemeEl?.getAttribute('data-scheme') || null,
      bg: cs.backgroundColor,
      pageBg: cs.getPropertyValue('--sc-bg-page').trim(),
    }
  })
  const darkish = /dark/i.test(info.colorScheme) || info.dataTheme === 'dark' || info.dataScheme === 'dark'
  if (darkish) throw new Error(`${label} went dark: ${JSON.stringify(info)}`)
  console.log('light-ok', label, info.colorScheme, info.dataScheme || '(root)', info.pageBg || info.bg)
}

const browser = await chromium.launch({ headless: true })
try {
  // Owner flower today — OS dark, UI must stay light
  {
    const ctx = await browser.newContext({ colorScheme: 'dark' })
    const { name, value } = cookieParts(flower.ownerCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()

    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, today)
    await page.waitForSelector('[data-flower-today], [data-flower-app]', { timeout: 25000 })
    await settle(page, 800)
    await assertStaysLight(page, 'flower-today-1440')
    await shot(page, 'flower-today-1440')

    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, today)
    await page.waitForSelector('[data-flower-today], [data-flower-app]', { timeout: 25000 })
    await settle(page, 800)
    await assertStaysLight(page, 'flower-today-390')
    await shot(page, 'flower-today-390')
    await ctx.close()
  }

  // Prokat today 1440
  if (prokatToday && prokat.cookies?.ownerStaff) {
    const ctx = await browser.newContext({ colorScheme: 'dark' })
    const pc = cookieParts(prokat.cookies.ownerStaff)
    await ctx.addCookies([{ name: pc.name, value: pc.value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, prokatToday)
    await settle(page, 1000)
    await assertStaysLight(page, 'prokat-today-1440')
    await shot(page, 'prokat-today-1440')
    await ctx.close()
  } else {
    console.warn('skip prokat — missing url/cookie')
  }

  // Shop catalog 1440
  {
    const ctx = await browser.newContext({ colorScheme: 'dark' })
    const { name, value } = cookieParts(catalog.ownerCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, shopCatalog)
    await settle(page, 1000)
    await assertStaysLight(page, 'shop-catalog-1440')
    await shot(page, 'shop-catalog-1440')
    await ctx.close()
  }

  // Flower client orders 390
  {
    const ctx = await browser.newContext({ colorScheme: 'dark' })
    const { name, value } = cookieParts(account.clientCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, clientOrders)
    await settle(page, 1000)
    await assertStaysLight(page, 'flower-client-orders-390')
    await shot(page, 'flower-client-orders-390')
    await ctx.close()
  }

  // Storefront home 390 (public / client)
  {
    const ctx = await browser.newContext({ colorScheme: 'dark' })
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, storefront)
    await settle(page, 1000)
    await assertStaysLight(page, 'storefront-home-390')
    await shot(page, 'storefront-home-390')
    await ctx.close()
  }
} finally {
  await browser.close()
}

console.log('\nNODARK CAPTURE DONE')
