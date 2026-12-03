#!/usr/bin/env node
/** Round-2 self-check for flower client account. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const clientCookie = fixture.clientCookie
const login = fixture.loginUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const dates = fixture.accountDatesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const profile = fixture.accountProfileUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const storefront = fixture.storefrontUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  // 1) Login
  {
    const context = await browser.newContext()
    const page = await context.newPage()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(login, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(1200)
    const text = await page.locator('[data-v2-login]').innerText()
    const shopHits = (text.match(/Цветочный магазин/g) || []).length
    ok('login shop name once', shopHits === 1, `count=${shopHits}`)
    ok('login subtitle', text.includes('Вход в личный кабинет'))
    ok('login return link', await page.locator('a', { hasText: 'Вернуться в магазин' }).count() === 1)
    const formPad = await page.locator('[data-v2-login] form').evaluate(el => getComputedStyle(el).padding)
    ok('login form flush padding', formPad === '0px' || formPad === '0px 0px', formPad)
    await context.close()
  }

  const context = await browser.newContext()
  const { name, value } = cookieParts(clientCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  // 2) Dates
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(dates, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-dates]', { timeout: 20000 })
  await page.waitForTimeout(1000)
  const dateText = await page.locator('[data-flower-account-dates]').innerText()
  ok('dates Кому label', /Кому:\s/i.test(dateText) && !/для Алексей|для мама/i.test(dateText), dateText.slice(0, 200))
  ok('dates anniversary demo', dateText.includes('Годовщина свадьбы') && dateText.includes('жена'))
  const orderBtns = page.locator('[data-flower-order-for-date]')
  const btnCount = await orderBtns.count()
  const primaryCount = await page.locator('[data-flower-order-for-date][data-primary]').count()
  ok('dates one primary CTA', btnCount >= 1 && primaryCount === 1, `btns=${btnCount} primary=${primaryCount}`)

  // 3) Orders
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await page.waitForTimeout(1000)
  const days = await page.locator('[data-flower-account-orders] .meta, [data-flower-account-orders] li').evaluateAll(nodes => {
    const labels = []
    for (const node of nodes) {
      const t = node.textContent || ''
      const m = t.match(/(\d{2}\.\d{2}\.\d{4})/g)
      if (m) labels.push(...m)
    }
    return [...new Set(labels)]
  })
  ok('orders dates spread', days.length >= 3, days.join(', '))
  const todayHits = days.filter(d => d === '03.12.2026').length
  ok('orders today not all', todayHits <= 2, `today=${todayHits} unique=${days.length}`)
  const desktopRepeat = page.locator('[data-flower-repeat-order="desktop"]')
  ok('orders desktop Повторить visible', await desktopRepeat.first().isVisible())
  const topRight = await desktopRepeat.first().evaluate(el => {
    const card = el.closest('li')
    const cr = card.getBoundingClientRect()
    const br = el.getBoundingClientRect()
    return { nearTop: br.top - cr.top < 48, nearRight: cr.right - br.right < 24 }
  })
  ok('orders Повторить top-right', topRight.nearTop && topRight.nearRight, JSON.stringify(topRight))
  const clamp = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-flower-account-orders] p')]
      .find(node => /composition/i.test(node.className))
    if (!el) return null
    const s = getComputedStyle(el)
    return { clamp: s.webkitLineClamp || s.lineClamp, overflow: s.overflow, className: el.className }
  })
  ok('orders composition clamp', Boolean(clamp) && String(clamp.clamp) === '2' && clamp.overflow === 'hidden', JSON.stringify(clamp))

  // 4) Profile email
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(profile, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-profile]', { timeout: 20000 })
  await page.waitForTimeout(800)
  const emailVal = await page.locator('#flower-account-profile-email').inputValue()
  ok('profile email realistic', emailVal === 'alexey@example.ru', emailVal)

  // 5) Header 390
  await page.goto(storefront, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-client-header]', { timeout: 20000 })
  await page.waitForTimeout(800)
  const brandVisible = await page.locator('[data-flower-client-header] button').first().locator('span').isVisible().catch(() => false)
  const chipNameVisible = await page.locator('[data-flower-account-entry][data-authenticated] > span').isVisible().catch(() => false)
  const brandText = await page.locator('[data-flower-client-header]').innerText()
  ok('header 390 no truncated shop', !brandText.includes('…') && !brandText.includes('Цветочн…'), brandText.slice(0, 120))
  ok('header 390 initials-only chip', chipNameVisible === false, `chipName=${chipNameVisible} brandSpan=${brandVisible}`)

  await context.close()
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
