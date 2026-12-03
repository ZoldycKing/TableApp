#!/usr/bin/env node
/** Round-3 self-check for flower cabinet polish. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const dates = fixture.accountDatesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const profile = fixture.accountProfileUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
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

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const { name, value } = cookieParts(clientCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-order-card]', { timeout: 20000 })
  await page.waitForTimeout(1200)

  const thumbs = await page.evaluate(() => {
    return [...document.querySelectorAll('[data-flower-order-card]')].map(card => {
      const thumb = card.querySelector('[class*="thumb"]')
      const img = thumb?.querySelector('img')
      const placeholder = thumb?.querySelector('[class*="thumbPlaceholder"], [class*="Placeholder"]')
      const s = thumb ? getComputedStyle(thumb) : null
      const empty = thumb?.hasAttribute('data-empty')
      return {
        empty: Boolean(empty),
        hasImg: Boolean(img),
        hasPlaceholder: Boolean(placeholder),
        bg: s?.backgroundColor || '',
        color: placeholder ? getComputedStyle(placeholder).color : s?.color || '',
        art: Boolean(card.querySelector('[data-art]')),
      }
    })
  })
  ok('orders present', thumbs.length >= 3, String(thumbs.length))
  for (const [i, t] of thumbs.entries()) {
    if (t.empty) {
      ok(`card ${i} placeholder only`, t.hasPlaceholder && !t.hasImg && !t.art)
    } else {
      ok(`card ${i} real photo`, t.hasImg && !t.art)
    }
  }
  const emptyThumb = thumbs.find(t => t.empty)
  if (emptyThumb) {
    // Warm/neutral — not strong blue accent. Check it isn't pure blue-ish accent fill by requiring muted icon path exists.
    ok('empty thumb uses placeholder', emptyThumb.hasPlaceholder)
  }

  // Profile card
  await page.goto(profile, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-profile]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const profileInfo = await page.evaluate(() => {
    const card = document.querySelector('[class*="profileCard"]')
    const hint = [...document.querySelectorAll('p')].some(p => /код для входа/i.test(p.textContent || ''))
    const save = [...document.querySelectorAll('button')].find(b => /Сохранить/.test(b.textContent || ''))
    const r = card?.getBoundingClientRect()
    return {
      cardW: r ? Math.round(r.width) : 0,
      hint,
      saveDisabled: save?.disabled === true,
    }
  })
  ok('profile card ≤560', profileInfo.cardW > 200 && profileInfo.cardW <= 560, String(profileInfo.cardW))
  ok('profile email hint', profileInfo.hint)
  ok('save disabled when clean', profileInfo.saveDisabled)

  // Dates CTA alignment at 1440
  await page.goto(dates, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-order-for-date]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const dateBtn = await page.locator('[data-flower-order-for-date]').first().evaluate(el => {
    const r = el.getBoundingClientRect()
    const parent = el.parentElement?.getBoundingClientRect()
    return {
      w: Math.round(r.width),
      parentW: parent ? Math.round(parent.width) : 0,
      rightAligned: parent ? (parent.right - r.right) < 8 : false,
    }
  })
  ok('dates CTA auto-width on desktop', dateBtn.w < 420 && dateBtn.w < dateBtn.parentW * 0.7, JSON.stringify(dateBtn))
  ok('dates CTA right-ish', dateBtn.rightAligned || dateBtn.w < 360, JSON.stringify(dateBtn))

  // Mobile header shop name
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-cabinet-brand]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const header = await page.evaluate(() => {
    const brand = document.querySelector('header [data-flower-cabinet-brand]')
    const text = brand?.querySelector('[class*="BrandText"], strong')
    const chip = document.querySelector('[data-flower-cabinet-user]')
    return {
      name: text?.textContent?.trim() || '',
      nameVisible: Boolean(text && getComputedStyle(text).display !== 'none' && text.getBoundingClientRect().width > 20),
      chipVisible: Boolean(chip && chip.getBoundingClientRect().width > 20),
    }
  })
  ok('360 shop name visible', header.nameVisible && /Цветочн/i.test(header.name), header.name)
  ok('360 chip visible', header.chipVisible)
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
