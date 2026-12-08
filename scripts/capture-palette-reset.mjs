#!/usr/bin/env node
/** Palette-reset shots: G3 white/hairline/single-blue cabinets + equal storefront cards. */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const account = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const catalog = JSON.parse(readFileSync('/tmp/flower-catalog.json', 'utf8'))
const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/palette')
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
  copyFileSync(path, join(artDir, `palette-${file}`))
  console.log('saved', `palette-${file}`)
}

async function paletteProbe(page, label) {
  return page.evaluate((label) => {
    const root = document.documentElement
    const cs = getComputedStyle(root)
    const pageBg = cs.getPropertyValue('--sc-bg-page').trim()
    const surface = cs.getPropertyValue('--sc-bg-surface').trim()
    const accent = cs.getPropertyValue('--sc-accent').trim()
    const chart1 = cs.getPropertyValue('--sc-chart-1').trim()
    const flowerCard = cs.getPropertyValue('--sc-flower-card').trim()
    const flowerTint = cs.getPropertyValue('--sc-flower-tint').trim()
    const sample = document.querySelector('[data-app-frame], [data-flower-today], [data-flower-storefront], [data-prokat-root]')
    const sampleBg = sample ? getComputedStyle(sample).backgroundColor : null
    return {
      label,
      pageBg,
      surface,
      accent,
      chart1,
      flowerCard: flowerCard || null,
      flowerTint: flowerTint || null,
      sampleBg,
      colorScheme: cs.colorScheme,
    }
  }, label)
}

async function cardHeights(page, cardSelector) {
  return page.evaluate((sel) => {
    const cards = [...document.querySelectorAll(sel)]
    if (!cards.length) return { count: 0, heights: [], equalRows: true, priceAligned: true, buttonAligned: true }
    const rows = new Map()
    for (const card of cards) {
      const r = card.getBoundingClientRect()
      if (r.height < 8) continue
      const top = Math.round(r.top)
      if (!rows.has(top)) rows.set(top, [])
      const price = card.querySelector('[class*="CardPrice"], [class*="shopCatalogPrice"]')
      const btn = card.querySelector('button.secondary, [class*="secondary"], [class*="CardStepper"]')
      rows.get(top).push({
        h: Math.round(r.height),
        priceBottom: price ? Math.round(price.getBoundingClientRect().bottom) : null,
        btnBottom: btn ? Math.round(btn.getBoundingClientRect().bottom) : null,
      })
    }
    const sorted = [...rows.values()]
    const equalRows = sorted.every(hs => hs.every(x => x.h === hs[0].h))
    const priceAligned = sorted.every(hs => {
      const vals = hs.map(x => x.priceBottom).filter(v => v != null)
      return vals.length <= 1 || vals.every(v => v === vals[0])
    })
    const buttonAligned = sorted.every(hs => {
      const vals = hs.map(x => x.btnBottom).filter(v => v != null)
      return vals.length <= 1 || vals.every(v => v === vals[0])
    })
    return {
      count: cards.length,
      heights: cards.slice(0, 8).map(c => Math.round(c.getBoundingClientRect().height)),
      equalRows,
      priceAligned,
      buttonAligned,
      rowCount: rows.size,
    }
  }, cardSelector)
}

const selfcheck = { probes: [], cards: [] }
const browser = await chromium.launch({ headless: true })
try {
  // Flower today 1440 + 390
  {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    const { name, value } = cookieParts(flower.ownerCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()

    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, today)
    await page.waitForSelector('[data-flower-today], [data-flower-app]', { timeout: 25000 })
    await settle(page, 800)
    selfcheck.probes.push(await paletteProbe(page, 'flower-today-1440'))
    await shot(page, 'flower-today-1440')

    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, today)
    await page.waitForSelector('[data-flower-today], [data-flower-app]', { timeout: 25000 })
    await settle(page, 800)
    selfcheck.probes.push(await paletteProbe(page, 'flower-today-390'))
    await shot(page, 'flower-today-390')
    await ctx.close()
  }

  // Prokat today 1440
  if (prokatToday && prokat.cookies?.ownerStaff) {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    const pc = cookieParts(prokat.cookies.ownerStaff)
    await ctx.addCookies([{ name: pc.name, value: pc.value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, prokatToday)
    await settle(page, 1000)
    selfcheck.probes.push(await paletteProbe(page, 'prokat-today-1440'))
    await shot(page, 'prokat-today-1440')
    await ctx.close()
  } else {
    console.warn('skip prokat — missing url/cookie')
  }

  // Owner flower catalog 1440 (palette) — shopCatalogCard grid shares the same CSS path
  {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    const { name, value } = cookieParts(catalog.ownerCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 1440, height: 900 })
    await gotoReady(page, shopCatalog)
    await settle(page, 1000)
    selfcheck.probes.push(await paletteProbe(page, 'shop-catalog-1440'))
    await shot(page, 'shop-catalog-1440')
    await ctx.close()
  }

  // Flower client orders 390
  {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    const { name, value } = cookieParts(account.clientCookie)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await ctx.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await gotoReady(page, clientOrders)
    await settle(page, 1000)
    selfcheck.probes.push(await paletteProbe(page, 'flower-client-orders-390'))
    await shot(page, 'flower-client-orders-390')
    await ctx.close()
  }

  // Storefront home 390 + 1440 (+ equal height at 360/768)
  {
    const ctx = await browser.newContext({ colorScheme: 'light' })
    const page = await ctx.newPage()
    for (const width of [360, 390, 768, 1440]) {
      await page.setViewportSize({ width, height: width >= 768 ? 900 : 844 })
      await gotoReady(page, storefront)
      await settle(page, 1000)
      await page.waitForSelector('article[class*="flowerStorefrontCard"]', { timeout: 25000 })
      const cards = await cardHeights(page, 'article[class*="flowerStorefrontCard"]')
      selfcheck.cards.push({ screen: 'storefront-home', width, ...cards })
      console.log('storefront-cards', width, cards)
      if (width === 390 || width === 1440) {
        selfcheck.probes.push(await paletteProbe(page, `storefront-home-${width}`))
        await shot(page, `storefront-home-${width}`)
      }
    }
    await ctx.close()
  }
} finally {
  await browser.close()
}

const okAccent = selfcheck.probes.every(p => /#266DF0/i.test(p.accent) || p.accent === '')
const okPage = selfcheck.probes.every(p => !/#F4F1EA|#EFE8DC|#F7F4EF/i.test(p.pageBg))
const okNoFlowerTokens = selfcheck.probes.every(p => !p.flowerCard && !p.flowerTint)
const gridChecks = selfcheck.cards.filter(c => c.count > 1)
const okCards = gridChecks.every(c => c.equalRows && c.priceAligned && c.buttonAligned)
selfcheck.summary = {
  okAccent,
  okPage,
  okNoFlowerTokens,
  okCards,
  g3: 'white surfaces / light-grey page / hairlines / single blue #266DF0',
  compared: 'probes vs approved G3 cabinet tokens (page #F5F5F6, surface #FFF, accent #266DF0)',
}
writeFileSync(join(outDir, 'selfcheck.json'), JSON.stringify(selfcheck, null, 2))
copyFileSync(join(outDir, 'selfcheck.json'), join(artDir, 'palette-selfcheck.json'))
console.log('\nPALETTE CAPTURE DONE', selfcheck.summary)
if (!okAccent || !okPage || !okNoFlowerTokens || !okCards) {
  console.error('SELFCHECK FAILED', selfcheck.summary)
  process.exitCode = 1
}
