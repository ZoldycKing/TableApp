#!/usr/bin/env node
/** Service client cabinet fix shots → servis-fix-*. */
import { chromium } from 'playwright'
import { mkdirSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3210'
const outDir = join(process.cwd(), 'artifacts/servis-fix')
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
  copyFileSync(path, join(artDir, `servis-fix-${file}`))
  console.log('saved', `servis-fix-${file}`)
}

async function assertAligned(page, label) {
  const info = await page.evaluate(() => {
    const title = document.querySelector('[data-layout="list"] > header h2')
    const section = document.querySelector('.clientListSection h3, [class*="clientListSection"] h3')
    const empty = document.querySelector('[role="status"]')
    const me = [...document.querySelectorAll('nav [class*="me"] strong')].at(-1)
      || [...document.querySelectorAll('nav strong')].find(el => /Сидорова|Орлов|Петров|Ким|Гусев/.test(el.textContent || ''))
    const box = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { left: Math.round(r.left), text: (el.textContent || '').trim().slice(0, 40), width: Math.round(r.width) }
    }
    return {
      title: box(title),
      section: box(section),
      empty: box(empty),
      me: me ? { text: (me.textContent || '').trim(), width: Math.round(me.getBoundingClientRect().width) } : null,
      scheme: document.querySelector('[data-scheme]')?.getAttribute('data-scheme') || null,
    }
  })
  if (info.scheme === 'dark') throw new Error(`${label} went dark`)
  if (info.title && info.section) {
    const delta = Math.abs(info.title.left - info.section.left)
    if (delta > 4) throw new Error(`${label} misaligned title/section by ${delta}px: ${JSON.stringify(info)}`)
  }
  if (info.title && info.empty) {
    const delta = Math.abs(info.title.left - info.empty.left)
    if (delta > 8) throw new Error(`${label} misaligned title/empty by ${delta}px: ${JSON.stringify(info)}`)
  }
  console.log('aligned-ok', label, info)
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
    await assertAligned(page, 'client-1440')
    await shot(page, 'client-1440')

    await open(page, 'client-empty')
    await assertAligned(page, 'empty-1440')
    const name = await page.locator('nav strong').filter({ hasText: 'Игорь Орлов' }).first().textContent()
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
    await shot(page, 'client-390')

    await open(page, 'client-empty', true)
    await settle(page, 500)
    await shot(page, 'empty-390')
    await ctx.close()
  }
} finally {
  await browser.close()
}
