#!/usr/bin/env node
/** Self-check: Prokat Сегодня stamp column does not overlap the title. */
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'

const prokat = JSON.parse(readFileSync('/tmp/prokat-runtime.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const todayUrl = (prokat.urls?.staffDashboard || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const cookie = prokat.cookies?.ownerStaff || prokat.cookies?.staff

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

async function checkRows(page, label) {
  const rows = await page.evaluate(() => {
    const root = document.querySelector('[data-prokat-screen="today"]')
    if (!root) return []
    return [...root.querySelectorAll('[class*="__tk"], [class$="tk"]')].map(row => {
      const stamp = row.querySelector('[class*="__tm"], [class$="tm"], [class*=" mono"]')
        || row.querySelector('span')
      const title = row.querySelector('b')
      const sr = stamp?.getBoundingClientRect()
      const tr = title?.getBoundingClientRect()
      const stampText = (stamp?.textContent || '').trim()
      const gap = sr && tr ? tr.left - sr.right : null
      const overlap = Boolean(sr && tr && sr.right > tr.left + 1 && Math.abs(sr.top - tr.top) < 20)
      const above = Boolean(sr && tr && sr.bottom <= tr.top + 2)
      const tabular = stamp ? getComputedStyle(stamp).fontVariantNumeric : ''
      return {
        stampText,
        gap: gap == null ? null : Math.round(gap),
        overlap,
        above,
        tabular,
        fullYear: /\d{2}\.\d{2}\.\d{4}/.test(stampText),
      }
    })
  })
  ok(`${label} rows present`, rows.length >= 1, String(rows.length))
  for (const [i, row] of rows.entries()) {
    ok(`${label} row ${i} no overlap`, !row.overlap, JSON.stringify(row))
    if (row.gap != null && !row.above) {
      ok(`${label} row ${i} gap ≥12`, row.gap >= 12, String(row.gap))
    }
    ok(`${label} row ${i} no full year stamp`, !row.fullYear, row.stampText)
    ok(`${label} row ${i} tabular`, /tabular-nums/i.test(row.tabular), row.tabular)
  }
  return rows
}

const browser = await chromium.launch({ headless: true })
try {
  const context = await browser.newContext()
  const { name, value } = cookieParts(cookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()

  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(todayUrl, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-prokat-screen="today"]', { timeout: 20000 })
  await page.waitForTimeout(1200)
  await checkRows(page, '1440')

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto(todayUrl, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-prokat-screen="today"]', { timeout: 20000 })
  await page.waitForTimeout(1200)
  const mobile = await checkRows(page, '390')
  if (mobile.length) {
    ok('390 stamp above title (or side with gap)', mobile.every(r => r.above || (r.gap != null && r.gap >= 12 && !r.overlap)))
  }
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
