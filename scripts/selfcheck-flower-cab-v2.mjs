#!/usr/bin/env node
/** One-pass self-check for flower client cabinet v2 polish. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const fixture = JSON.parse(readFileSync('/tmp/flower-account.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const orders = fixture.accountOrdersUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const dates = fixture.accountDatesUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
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

  // Desktop shell
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await page.waitForTimeout(1200)

  const desk = await page.evaluate(() => {
    const frame = document.querySelector('[data-flower-cabinet]')
    const nav = document.querySelector('[data-flower-cabinet] nav')
    const brand = document.querySelector('[data-flower-cabinet-brand]')
    const user = document.querySelector('[data-flower-cabinet-user]')
    const sidebar = getComputedStyle(nav || document.body).gridArea || ''
    const content = document.querySelector('[data-flower-cabinet].content, [data-flower-cabinet] [data-flower-cabinet]')
      || document.querySelector('[data-app-frame][data-flower-cabinet] .content, [data-flower-cabinet] [class*="content"]')
    const contentEl = document.querySelector('[data-app-frame][data-flower-cabinet] [class*="content"]')
      || document.querySelector('[data-flower-cabinet][data-client-cabinet]')
    const contentNode = [...document.querySelectorAll('[data-flower-cabinet]')].find(el => el.className.includes('content'))
      || document.querySelector('[data-app-frame][data-flower-cabinet] [data-client-cabinet]')
    const maxW = contentNode ? getComputedStyle(contentNode).maxWidth : ''
    const navRect = nav?.getBoundingClientRect()
    const bodyRect = document.querySelector('[data-flower-cabinet] [class*="body"]')?.getBoundingClientRect()
    return {
      hasFrame: Boolean(frame),
      brandText: brand?.textContent?.trim() || '',
      brandHref: brand?.getAttribute('href') || '',
      userVisible: Boolean(user && user.getBoundingClientRect().width > 20),
      navTop: navRect ? navRect.top < 80 : false,
      bodyBelowNav: Boolean(navRect && bodyRect && bodyRect.top >= navRect.bottom - 2),
      maxWidth: maxW,
      tabLabels: [...(nav?.querySelectorAll('[data-nav-item] button span') || [])].map(el => el.textContent?.trim()).filter(Boolean),
    }
  })
  ok('desktop flower cabinet frame', desk.hasFrame)
  ok('desktop brand → shop', Boolean(desk.brandText && desk.brandHref.includes('screen=')), `${desk.brandText} ${desk.brandHref}`)
  const userVisible = await page.evaluate(() => {
    return [...document.querySelectorAll('[data-flower-cabinet-user]')].some(el => {
      const r = el.getBoundingClientRect()
      return r.width > 20 && r.height > 20
    })
  })
  ok('desktop user chip', userVisible)
  ok('desktop top nav', desk.navTop && desk.bodyBelowNav, JSON.stringify({ top: desk.navTop, below: desk.bodyBelowNav }))
  ok('desktop tabs', desk.tabLabels.includes('Мои заказы') && desk.tabLabels.includes('Памятные даты') && desk.tabLabels.includes('Профиль'), desk.tabLabels.join('|'))
  ok('content ~960', /960px|60rem/.test(desk.maxWidth) || desk.maxWidth === '960px', desk.maxWidth)

  // Orders card rules
  const orderInfo = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-flower-order-card]')]
    return cards.slice(0, 6).map(card => {
      const status = card.querySelector('[data-flower-order-status]')?.textContent?.trim() || ''
      const repeat = card.querySelectorAll('[data-flower-repeat-order]')
      const visibleRepeat = [...repeat].filter(btn => getComputedStyle(btn).display !== 'none')
      const thumb = card.querySelector('[class*="thumb"]')
      const list = card.querySelector('[class*="compositionList"]')
      const art = card.querySelector('[data-art]')
      return {
        status,
        repeatCount: visibleRepeat.length,
        thumbEmpty: thumb?.hasAttribute('data-empty') || false,
        hasList: Boolean(list),
        hasClipart: Boolean(art),
        thumbSize: thumb ? Math.round(thumb.getBoundingClientRect().width) : 0,
      }
    })
  })
  ok('orders have cards', orderInfo.length >= 3, String(orderInfo.length))
  for (const card of orderInfo) {
    const active = card.status === 'Собирается' || card.status === 'В доставке' || card.status === 'Новый'
    const done = card.status === 'Доставлен' || card.status === 'Выполнен'
    if (active) ok(`no Повторить on ${card.status}`, card.repeatCount === 0)
    if (done) ok(`Повторить on ${card.status}`, card.repeatCount >= 1)
    ok(`thumb 72 ${card.status}`, card.thumbSize === 72, String(card.thumbSize))
    ok(`composition list ${card.status}`, card.hasList)
    ok(`no clipart ${card.status}`, !card.hasClipart)
  }

  // Dates primary rule
  await page.goto(dates, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-dates]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const primary = await page.locator('[data-flower-order-for-date][data-primary]').count()
  const allCta = await page.locator('[data-flower-order-for-date]').count()
  ok('dates one primary', primary === 1 && allCta >= 1, `primary=${primary} all=${allCta}`)

  // Mobile bottom bar
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(orders, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-account-orders]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const mobile = await page.evaluate(() => {
    const nav = document.querySelector('[data-flower-cabinet] nav')
    const rect = nav?.getBoundingClientRect()
    const vh = window.innerHeight
    return {
      bottomNav: Boolean(rect && rect.bottom > vh - 120 && rect.top > vh / 2),
      brandInHeader: Boolean(document.querySelector('header [data-flower-cabinet-brand]')),
      clipped: Boolean(rect && (rect.left < -1 || rect.right > window.innerWidth + 1)),
    }
  })
  ok('mobile bottom tab bar', mobile.bottomNav, JSON.stringify(mobile))
  ok('mobile header brand', mobile.brandInHeader)
  ok('mobile nothing clipped', !mobile.clipped)
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
