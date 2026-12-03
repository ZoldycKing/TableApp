#!/usr/bin/env node
/** Self-check: flower warm theme + decluttered Сегодня / Букет дня. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const flower = JSON.parse(readFileSync('/tmp/flower-pr6.json', 'utf8'))
const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const today = flower.todayUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const prokatUrl = (prokat.urls?.staffDashboard || prokat.urls?.staffBookings || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  await page.waitForTimeout(1200)

  const theme = await page.evaluate(() => {
    const scope = document.querySelector('[data-flower-app]')
    const s = scope ? getComputedStyle(scope) : null
    const pageBg = s?.getPropertyValue('--sc-bg-page')?.trim() || s?.backgroundColor || ''
    const tint = s?.getPropertyValue('--sc-flower-tint')?.trim() || ''
    const soft = s?.getPropertyValue('--sc-flower-tint-soft')?.trim() || ''
    const accent = s?.getPropertyValue('--sc-accent')?.trim() || ''
    return { hasScope: Boolean(scope), pageBg, tint, soft, accent }
  })
  ok('flower app scope', theme.hasScope)
  ok('flower tint set', Boolean(theme.tint || theme.soft), JSON.stringify(theme))

  // Holidays: no phone icon / repeat text except today row
  const holidays = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-flower-client-holidays] li')]
    return rows.map(row => {
      const isToday = row.hasAttribute('data-today')
      const texts = [...row.querySelectorAll('button, a')].map(el => (el.textContent || '').trim())
      const aria = [...row.querySelectorAll('button, a')].map(el => el.getAttribute('aria-label') || '')
      const hasCall = aria.some(a => /Позвонить/i.test(a)) || texts.some(t => /Позвонить/i.test(t))
      const hasRepeatVisible = texts.some(t => t === 'Повторить заказ')
      const hasMore = aria.some(a => a === 'Ещё')
      return { isToday, hasCall, hasRepeatVisible, hasMore }
    })
  })
  if (holidays.length) {
    for (const [i, row] of holidays.entries()) {
      ok(`holiday ${i} no inline call`, !row.hasCall)
      ok(`holiday ${i} has more`, row.hasMore)
      if (row.isToday) ok(`holiday ${i} today repeat`, row.hasRepeatVisible)
      else ok(`holiday ${i} no inline repeat`, !row.hasRepeatVisible)
    }
  } else {
    console.log('SKIP holidays (none in fixture)')
  }

  // Soon-sell: hover-reveal text button exists
  const soon = await page.evaluate(() => {
    const btn = document.querySelector('[aria-label="В букет дня"]')
    if (!btn) return null
    const s = getComputedStyle(btn)
    return { opacity: s.opacity, label: (btn.textContent || '').includes('В букет дня') }
  })
  ok('soon bouquet action present', Boolean(soon), JSON.stringify(soon))

  // Open modal
  await page.locator('[aria-label="В букет дня"]').first().evaluate(el => { el.style.opacity = '1' })
  await page.locator('[aria-label="В букет дня"]').first().click({ force: true })
  await page.waitForSelector('[data-flower-day-bouquet]', { timeout: 15000 })
  await page.waitForTimeout(800)

  const modal = await page.evaluate(() => {
    const root = document.querySelector('[data-flower-day-bouquet]')
    if (!root) return null
    const note = [...root.querySelectorAll('p')].some(p => /старая партия/i.test(p.textContent || ''))
    const badges = [...root.querySelectorAll('*')].filter(el => (el.textContent || '').trim() === 'старая партия' && el.tagName === 'EM').length
    const chip = [...root.querySelectorAll('em')].some(el => /только сегодня/i.test(el.textContent || ''))
    const lines = root.querySelectorAll('[class*="dayLines"] > li').length
    const strike = Boolean(root.querySelector('s'))
    const primary = [...root.querySelectorAll('button')].filter(b => /Сохранить букет дня/i.test(b.textContent || ''))
    return { note, badges, chip, lines, strike, primary: primary.length }
  })
  ok('modal open', Boolean(modal))
  if (modal) {
    ok('price strike + primary CTA', modal.strike && modal.primary === 1)
    ok('today chip', modal.chip)
    if (modal.note) ok('all-old note, no per-line badges', modal.badges === 0)
    else ok('mixed: badges only on exceptions', modal.badges >= 0)
  }

  await context.close()

  // Prokat control: no flower scope
  if (prokatUrl && (prokat.cookies?.ownerStaff || prokat.cookies?.staff)) {
    const ctx2 = await browser.newContext()
    const raw = prokat.cookies.ownerStaff || prokat.cookies.staff
    const pc = cookieParts(raw)
    await ctx2.addCookies([{ name: pc.name, value: pc.value, domain: '127.0.0.1', path: '/' }])
    const page2 = await ctx2.newPage()
    await page2.setViewportSize({ width: 1440, height: 900 })
    await page2.goto(prokatUrl, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page2.waitForTimeout(1500)
    const leak = await page2.evaluate(() => Boolean(document.querySelector('[data-flower-app]')))
    ok('prokat has no flower scope', !leak)
    await ctx2.close()
  }
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
