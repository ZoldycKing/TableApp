#!/usr/bin/env node
/**
 * Flower PR1 fix-round screenshots.
 * Requires /tmp/flower-pr1.json and web on BASE (default :3917).
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr1.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-shop-pr1')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const slug = fixture.slug
const cookie = fixture.ownerCookie
const sklad = `${BASE}/a/${slug}`
const priemka = fixture.priemkaUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

async function settle(page) {
  await page.waitForTimeout(700)
}

async function shot(page, name, width, height) {
  await page.setViewportSize({ width, height })
  await settle(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `flower-pr1-${file}`))
  console.log('saved', file)
}

async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function fillReceiptLines(page) {
  // Open search / add first three distinct items
  const add = page.getByRole('button', { name: /Добавить позицию/ })
  for (let i = 0; i < 3; i += 1) {
    if (await add.count()) await add.first().click()
    else await page.getByRole('button', { name: /^\+ Добавить позицию$/ }).first().click()
    await settle(page)
    const search = page.getByPlaceholder('Название')
    if (await search.count()) await search.fill('')
    await settle(page)
    const picks = page.locator('button').filter({ hasText: 'Добавить' })
    const n = await picks.count()
    let clicked = false
    for (let j = 0; j < n; j += 1) {
      const btn = picks.nth(j)
      if (await btn.isDisabled()) continue
      await btn.click()
      clicked = true
      break
    }
    if (!clicked) throw new Error(`Could not add receipt line ${i + 1}`)
    await settle(page)
  }
  // Fill qty/price on lines so they look “filled”
  const qtyInputs = page.locator('[data-flower-field="lines"] input[inputmode="numeric"]')
  const priceInputs = page.locator('[data-flower-field="lines"] input[inputmode="decimal"]')
  const count = await qtyInputs.count()
  for (let i = 0; i < count; i += 1) {
    await qtyInputs.nth(i).fill(String(10 + i * 5))
    await priceInputs.nth(i).fill(String(40 + i * 10))
  }
  await settle(page)
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
const [name, value] = cookie.split('=')
await context.addCookies([{ name, value, url: BASE }])
const page = await context.newPage()

console.log('open sklad', sklad)
await page.goto(sklad, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'sklad-1440', 1440, 900)

await forceDark(page)
await shot(page, 'sklad-1440-light', 1440, 900)

await forceLight(page)
await shot(page, 'sklad-390', 390, 844)

console.log('open priemka', priemka)
await page.goto(priemka, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await fillReceiptLines(page)
await shot(page, 'priemka-1440', 1440, 900)
await shot(page, 'priemka-390', 390, 844)

// Extra smoke sizes
await page.goto(sklad, { waitUntil: 'networkidle' })
await forceLight(page)
await shot(page, 'sklad-360', 360, 740)
await shot(page, 'sklad-768', 768, 900)
await shot(page, 'sklad-1920', 1920, 1080)

await browser.close()
console.log('done')
