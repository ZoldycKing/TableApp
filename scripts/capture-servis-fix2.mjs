#!/usr/bin/env node
/** Service client cabinet follow-up shots → servis-fix2-*. */
import { chromium } from 'playwright'
import { mkdirSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/servis-fix2')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

async function settle(page, ms = 700) {
  await page.waitForTimeout(ms)
}

async function open(page, view, phone = false) {
  const params = new URLSearchParams({ view, scheme: 'light' })
  if (phone) params.set('phone', '1')
  await page.goto(`${BASE}/service-shot?${params}`, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await page.waitForFunction(() => {
    const screen = document.querySelector('[data-service-screen]')
    const attr = screen?.getAttribute('data-service-screen')
    return Boolean(screen && attr && attr !== 'loading')
  }, { timeout: 45000 })
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {})
  await settle(page, 800)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    window.scrollTo(0, 0)
  })
  await settle(page, 250)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `servis-fix2-${file}`))
  console.log('saved', `servis-fix2-${file}`)
}

async function assertClientChrome(page, label) {
  const info = await page.evaluate(() => {
    const text = document.body?.innerText || ''
    const frame = document.querySelector('[data-client-cabinet]')
    const storeBack = document.querySelector('[data-flower-store-back], a[class*="storeBack"]')
    return {
      clientCabinet: Boolean(frame),
      hasConstructor: /Конструктор/.test(text),
      hasClientPageCard: /Страница для клиентов/.test(text),
      hasStoreBack: Boolean(storeBack) || /← В магазин/.test(text),
      hasCabinet: text.includes('Кабинет'),
      hasChat: text.includes('Чат'),
      plurals: [...text.matchAll(/Осталось\s+\d+\s+\S+/g)].map(m => m[0]),
      badAbbrev: /Осталось\s+\d+\s+дн\b/.test(text) || /Ждёт выдачи\s+\d+\s+дн\b/.test(text),
      me: [...document.querySelectorAll('nav strong, [class*="me"] strong')]
        .map(el => (el.textContent || '').trim())
        .find(Boolean) || null,
    }
  })
  if (!info.clientCabinet) throw new Error(`${label}: missing data-client-cabinet`)
  if (info.hasConstructor) throw new Error(`${label}: client saw Конструктор`)
  if (info.hasClientPageCard) throw new Error(`${label}: client saw Страница для клиентов`)
  if (!info.hasStoreBack) throw new Error(`${label}: missing ← В магазин`)
  if (!info.hasCabinet) throw new Error(`${label}: missing Кабинет nav`)
  if (!info.hasChat) throw new Error(`${label}: missing Чат nav`)
  if (info.badAbbrev) throw new Error(`${label}: abbreviated day plural still present: ${JSON.stringify(info.plurals)}`)
  for (const line of info.plurals) {
    if (!/Осталось \d+ (день|дня|дней)(?:\s|$)/.test(line)) {
      throw new Error(`${label}: bad plural «${line}»`)
    }
  }
  console.log('client-chrome-ok', label, info)
}

const browser = await chromium.launch({ headless: true })
try {
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      colorScheme: 'light',
      deviceScaleFactor: 1,
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(45000)

    await open(page, 'client')
    await assertClientChrome(page, 'client-1440')
    await shot(page, 'client-1440')

    await open(page, 'client-empty')
    await assertClientChrome(page, 'empty-1440')
    const name = await page.locator('[class*="me"] strong, nav strong').filter({ hasText: 'Игорь Орлов' }).first().textContent()
    if (!name?.includes('Игорь Орлов')) throw new Error(`expected sidebar Игорь Орлов, got ${name}`)
    await shot(page, 'empty-1440')
    await ctx.close()
  }

  {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'ru-RU',
      timezoneId: 'Europe/Moscow',
      colorScheme: 'light',
      deviceScaleFactor: 2,
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(45000)

    await open(page, 'client', true)
    await settle(page, 500)
    await assertClientChrome(page, 'client-390')
    await shot(page, 'client-390')

    await open(page, 'client-empty', true)
    await settle(page, 500)
    await assertClientChrome(page, 'empty-390')
    await shot(page, 'empty-390')
    await ctx.close()
  }
} finally {
  await browser.close()
}

console.log('\nSERVIS FIX2 CAPTURE DONE')
