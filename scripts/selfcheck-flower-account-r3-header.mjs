#!/usr/bin/env node
/** Round-3 storefront header self-check (360 / 390 / 768, guest + logged-in). */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const clientCookie = fixture.clientCookie

const fails = []
const ok = (label, pass, detail = '') => {
  if (pass) console.log('OK ', label, detail)
  else {
    fails.push(`${label}${detail ? `: ${detail}` : ''}`)
    console.log('FAIL', label, detail)
  }
}

function cookieParts(raw) {
  const [name, ...rest] = String(raw).split('=')
  return { name, value: rest.join('=') }
}

async function measureHeader(page) {
  return page.evaluate(() => {
    const header = document.querySelector('[data-flower-client-header]')
    if (!header) return null
    const brand = header.querySelector('button')
    const mark = brand?.querySelector('[class*="appIcon"], [data-custom], svg, img')
    const entry = header.querySelector('[data-flower-account-entry]')
    const avatar = entry?.querySelector('[class*="avatar"]')
    const initials = avatar?.textContent?.trim() || ''
    const cart = header.querySelector('[data-flower-cart-open]')
    const hr = header.getBoundingClientRect()
    const mr = mark?.getBoundingClientRect()
    const ar = avatar?.getBoundingClientRect() || entry?.getBoundingClientRect()
    const cr = cart?.getBoundingClientRect()
    const clipped = (r) => !r || r.width < 2 || r.height < 2
      || r.left < hr.left - 1 || r.right > hr.right + 1
      || r.top < hr.top - 2 || r.bottom > hr.bottom + 2
    return {
      brandText: brand?.querySelector('[class*="BrandText"]')?.textContent || '',
      brandTextVisible: Boolean(brand?.querySelector('[class*="BrandText"]') && getComputedStyle(brand.querySelector('[class*="BrandText"]')).display !== 'none'),
      markVisible: Boolean(mark && !clipped(mr) && (mr?.width || 0) >= 20),
      markSize: mr ? { w: Math.round(mr.width), h: Math.round(mr.height) } : null,
      entryAuth: entry?.hasAttribute('data-authenticated') || false,
      entryGuest: entry?.hasAttribute('data-guest') || false,
      entryLabel: entry?.getAttribute('aria-label') || '',
      initials,
      avatarSize: ar ? { w: Math.round(ar.width), h: Math.round(ar.height) } : null,
      avatarVisible: Boolean(ar && !clipped(ar) && ar.width >= 32),
      cartVisible: Boolean(cart && cr && !clipped(cr) && cr.width >= 20),
      labelDisplay: entry?.querySelector('[class*="CabinetLabel"]')
        ? getComputedStyle(entry.querySelector('[class*="CabinetLabel"]')).display
        : null,
    }
  })
}

const browser = await chromium.launch({ headless: true })
try {
  // Logged-in checks
  {
    const context = await browser.newContext()
    const { name, value } = cookieParts(clientCookie)
    await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
    const page = await context.newPage()

    for (const width of [360, 390, 768]) {
      await page.setViewportSize({ width, height: 844 })
      await page.goto(storefront, { waitUntil: 'domcontentloaded', timeout: 60000 })
      await page.waitForSelector('[data-flower-client-header]', { timeout: 20000 })
      await page.waitForTimeout(900)
      const m = await measureHeader(page)
      const narrow = width <= 480
      ok(`${width} mark visible`, Boolean(m?.markVisible), JSON.stringify(m?.markSize))
      ok(`${width} avatar АЛ`, Boolean(m?.avatarVisible) && m?.initials === 'АЛ', JSON.stringify({ initials: m?.initials, size: m?.avatarSize }))
      ok(`${width} cart visible`, Boolean(m?.cartVisible))
      if (narrow) {
        ok(`${width} brand text hidden`, m?.brandTextVisible === false)
        ok(`${width} name hidden`, m?.labelDisplay === 'none')
        ok(`${width} avatar ~40`, Boolean(m?.avatarSize && m.avatarSize.w >= 38 && m.avatarSize.w <= 42), JSON.stringify(m?.avatarSize))
      } else {
        ok(`${width} brand text shown`, m?.brandTextVisible === true, m?.brandText)
        ok(`${width} name shown`, m?.labelDisplay !== 'none')
      }
    }
    await context.close()
  }

  // Guest 390
  {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(storefront, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForSelector('[data-flower-client-header]', { timeout: 20000 })
    await page.waitForTimeout(900)
    const m = await measureHeader(page)
    ok('guest mark visible', Boolean(m?.markVisible), JSON.stringify(m?.markSize))
    ok('guest Войти entry', m?.entryGuest === true && /Войти/i.test(m?.entryLabel || ''), m?.entryLabel)
    ok('guest cart visible', Boolean(m?.cartVisible))
    await context.close()
  }
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
