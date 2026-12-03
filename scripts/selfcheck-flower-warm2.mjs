#!/usr/bin/env node
/** Round-2 self-check for flower warm theme polish. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const today = flower.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  const { name, value } = cookieParts(flower.ownerCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(today, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-today]', { timeout: 20000 })
  await page.waitForTimeout(1000)

  // Dark card separation
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'dark'))
  })
  await page.waitForTimeout(400)
  const darkCards = await page.evaluate(() => {
    const scope = document.querySelector('[data-flower-app]')
    const pageBg = scope ? getComputedStyle(scope).getPropertyValue('--sc-bg-page').trim() : ''
    const card = scope ? getComputedStyle(scope).getPropertyValue('--sc-flower-card').trim() : ''
    const kpi = [...document.querySelectorAll('[data-flower-today] [class]')].find(el =>
      el.className.split(/\s+/).some(c => /__kpi$/.test(c) || c === 'kpi')
    )
    const list = document.querySelector('[data-flower-today] [class*="rowList"]')
    const slot = document.querySelector('[data-flower-today] [class*="slotRow"]')
    const holidays = document.querySelector('[data-flower-client-holidays] [class*="holidayRows"]')
    const read = el => el ? getComputedStyle(el).backgroundColor : ''
    return {
      pageBg,
      card,
      kpi: read(kpi),
      list: read(list),
      slot: read(slot),
      holidays: read(holidays),
      kpiBorder: kpi ? getComputedStyle(kpi).borderTopWidth : '',
      listBorder: list ? getComputedStyle(list).borderTopWidth : '',
    }
  })
  ok('dark flower-card token', Boolean(darkCards.card), darkCards.card)
  ok('dark kpi bordered', darkCards.kpiBorder !== '0px')
  ok('dark list bordered', darkCards.listBorder !== '0px')
  ok('dark kpi differs from transparent', darkCards.kpi && darkCards.kpi !== 'rgba(0, 0, 0, 0)')

  // Light modal inputs / steppers
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await page.waitForTimeout(300)
  await page.locator('[aria-label="В букет дня"]').first().evaluate(el => { el.style.opacity = '1' })
  await page.locator('[aria-label="В букет дня"]').first().click({ force: true })
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 15000 })
  await page.waitForTimeout(600)

  const modal = await page.evaluate(() => {
    const root = document.querySelector('[data-flower-day-bouquet]')
    const input = root?.querySelector('input')
    const stepperBtn = root?.querySelector('[class*="shopQtyButton"]')
    const name = root?.querySelector('[class*="dayLineName"]')
    const is = el => el ? getComputedStyle(el) : null
    const inputBg = is(input)?.backgroundColor || ''
    const stepBg = is(stepperBtn)?.backgroundColor || ''
    const clamp = name ? (getComputedStyle(name).webkitLineClamp || getComputedStyle(name).getPropertyValue('line-clamp')) : ''
    const whiteSpace = name ? getComputedStyle(name).whiteSpace : ''
    return { inputBg, stepBg, clamp, whiteSpace }
  })
  ok('modal input not page-beige wash', !/efe8dc/i.test(modal.inputBg) && modal.inputBg !== 'rgba(0, 0, 0, 0)', modal.inputBg)
  ok('stepper ghost/transparent-ish', /rgba\(0,\s*0,\s*0,\s*0\)|transparent/i.test(modal.stepBg) || modal.stepBg === 'rgba(0, 0, 0, 0)', modal.stepBg)
  ok('name can wrap 2 lines', modal.whiteSpace === 'normal' || String(modal.clamp) === '2', JSON.stringify(modal))

  // Mobile holiday layout: badge + more same row
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(today, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-client-holidays]', { timeout: 20000 })
  await page.waitForTimeout(900)
  const mobileHoliday = await page.evaluate(() => {
    const row = document.querySelector('[data-flower-client-holidays] li[data-today]') || document.querySelector('[data-flower-client-holidays] li')
    if (!row) return null
    const badge = row.querySelector('[class*="relativeBadge"]')
    const more = row.querySelector('[aria-label="Ещё"]')
    const repeat = [...row.querySelectorAll('button')].find(b => /Повторить заказ/.test(b.textContent || ''))
    const br = badge?.getBoundingClientRect()
    const mr = more?.getBoundingClientRect()
    const rr = repeat?.getBoundingClientRect()
    const cr = row.querySelector('[class*="holidayCopy"]')?.getBoundingClientRect()
    return {
      sameRow: Boolean(br && mr && Math.abs(br.top - mr.top) < 12),
      repeatBelow: Boolean(rr && cr && rr.top >= cr.bottom - 2),
    }
  })
  ok('mobile chip+more same row', Boolean(mobileHoliday?.sameRow), JSON.stringify(mobileHoliday))
  ok('mobile today repeat under copy', !mobileHoliday || mobileHoliday.repeatBelow !== false, JSON.stringify(mobileHoliday))
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
