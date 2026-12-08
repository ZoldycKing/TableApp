#!/usr/bin/env node
/** Self-check: OS dark preference must not switch the product off light. */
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
  const context = await browser.newContext({ colorScheme: 'dark' })
  const { name, value } = cookieParts(flower.ownerCookie)
  await context.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  const page = await context.newPage()
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(today, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForSelector('[data-flower-today], [data-flower-app], [data-scheme]', { timeout: 25000 })
  await page.waitForTimeout(1000)

  const info = await page.evaluate(() => {
    const root = document.documentElement
    const schemeEl = document.querySelector('[data-scheme]')
    const cs = getComputedStyle(root)
    const pageToken = cs.getPropertyValue('--sc-bg-page').trim()
    const bodyBg = getComputedStyle(document.body).backgroundColor
    return {
      htmlColorScheme: root.style.colorScheme || cs.colorScheme,
      dataTheme: root.getAttribute('data-theme'),
      dataScheme: schemeEl?.getAttribute('data-scheme') || null,
      pageToken,
      bodyBg,
      matchMediaDark: window.matchMedia('(prefers-color-scheme: dark)').matches,
      temaControls: [...document.querySelectorAll('button, [role="option"]')]
        .some(el => /^(Тема|Тёмная|Системная)$/i.test((el.textContent || '').trim())),
    }
  })

  ok('OS reports dark preference', info.matchMediaDark === true, JSON.stringify({ matchMediaDark: info.matchMediaDark }))
  ok('html color-scheme stays light', !/dark/i.test(info.htmlColorScheme || ''), info.htmlColorScheme)
  ok('no data-theme=dark', info.dataTheme !== 'dark', String(info.dataTheme))
  ok('app data-scheme is light (or unset)', info.dataScheme === 'light' || info.dataScheme == null, String(info.dataScheme))
  ok('page token is light paper', !/#1[0-9a-f]{5}/i.test(info.pageToken) && info.pageToken !== '', info.pageToken || info.bodyBg)
  ok('no Тема / Тёмная controls', info.temaControls === false)
} finally {
  await browser.close()
}

if (fails.length) {
  console.error('\nSELF-CHECK FAILED:\n- ' + fails.join('\n- '))
  process.exit(1)
}
console.log('\nSELF-CHECK PASSED')
