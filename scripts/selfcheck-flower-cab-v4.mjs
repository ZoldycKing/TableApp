#!/usr/bin/env node
/** v4 self-check: nowrap money segments, Flower2 placeholder, Save disabled. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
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

  // 360: money wraps only between segments; ₽ never alone
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-order-card]', { timeout: 20000 })
  await page.waitForTimeout(1200)

  const metaCheck = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-flower-order-card]')]
    return cards.slice(0, 4).map(card => {
      const segs = [...card.querySelectorAll('[class*="metaSeg"]')]
      const segTexts = segs.map(s => s.textContent || '')
      const money = segs.find(s => /₽/.test(s.textContent || ''))
      const moneyText = money?.textContent || ''
      const hasNbsp = moneyText.includes('\u00a0')
      const nowrap = money ? getComputedStyle(money).whiteSpace === 'nowrap' : false
      // Range height of money seg should be ~one line (not ₽ alone below)
      const r = money?.getBoundingClientRect()
      const lineish = r ? r.height < 28 : false
      // Placeholder should be stem+bloom SVG (multiple path + circle), not Tabler IconFlower alone
      const thumbSvg = card.querySelector('[class*="thumbPlaceholder"] svg')
      const pathCount = thumbSvg ? thumbSvg.querySelectorAll('path').length : 0
      const hasCircle = Boolean(thumbSvg?.querySelector('circle'))
      return {
        segTexts,
        moneyText,
        hasNbsp,
        nowrap,
        lineish,
        pathCount,
        hasCircle,
        moneyH: r ? Math.round(r.height) : 0,
      }
    })
  })
  ok('meta segments present', metaCheck.every(c => c.segTexts.length >= 2), JSON.stringify(metaCheck.map(c => c.segTexts)))
  for (const [i, c] of metaCheck.entries()) {
    ok(`card ${i} money nowrap`, c.nowrap && c.lineish, JSON.stringify({ money: c.moneyText, h: c.moneyH }))
    ok(`card ${i} money nbsp`, c.hasNbsp && /₽/.test(c.moneyText), JSON.stringify(c.moneyText.split('').map(ch => ch === '\u00a0' ? 'NBSP' : ch).join('')))
    ok(`card ${i} flower2 glyph`, c.pathCount >= 3 && c.hasCircle, `paths=${c.pathCount} circle=${c.hasCircle}`)
  }

  // Header shop name still present at 360
  const header = await page.evaluate(() => {
    const brand = document.querySelector('header [data-flower-cabinet-brand]')
    const text = brand?.querySelector('[class*="BrandText"], strong')
    return {
      name: text?.textContent?.trim() || '',
      visible: Boolean(text && getComputedStyle(text).display !== 'none' && text.getBoundingClientRect().width > 20),
    }
  })
  ok('360 shop name', header.visible && /Цветочн/i.test(header.name), header.name)

  // Profile Save disabled when clean
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(profile, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-profile]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const profileInfo = await page.evaluate(() => {
    const save = [...document.querySelectorAll('button')].find(b => /^Сохранить$/.test((b.textContent || '').trim()))
    return { disabled: save?.disabled === true }
  })
  ok('save disabled when clean', profileInfo.disabled)

  // Toggle dirty then clean via React-friendly native setter
  const nameInput = page.locator('#flower-account-profile-name')
  const saveBtn = page.getByRole('button', { name: 'Сохранить', exact: true })
  const originalName = await nameInput.inputValue()
  await nameInput.fill(originalName + 'x')
  await page.waitForTimeout(80)
  ok('save enables when dirty', !(await saveBtn.isDisabled()))
  await nameInput.fill(originalName)
  await page.waitForTimeout(80)
  ok('save disables when reverted', await saveBtn.isDisabled())
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
