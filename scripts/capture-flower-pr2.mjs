#!/usr/bin/env node
/**
 * Flower PR2 fix screenshots:
 * journal 1440 light+dark, modal 1440 with item+reason, stock hover Списать, journal 390.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr2.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-shop-pr2')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const slug = fixture.slug
const cookie = fixture.ownerCookie
const sklad = `${BASE}/a/${slug}`
const writeoffs = fixture.writeoffsUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

async function settle(page, ms = 700) {
  await page.waitForTimeout(ms)
}

async function blur(page) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
}

async function shot(page, name) {
  await blur(page)
  const file = `${name}.png`
  const path = join(outDir, file)
  await page.screenshot({ path, fullPage: false })
  copyFileSync(path, join(artDir, `flower-pr2-${file}`))
  console.log('saved', file)
}

async function forceLight(page) {
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.querySelectorAll('[data-scheme]').forEach(el => el.setAttribute('data-scheme', 'light'))
  })
  await settle(page)
}

async function openWriteOffModal(page) {
  const trigger = page.locator('[class*="purchaseToolbarEnd"] button, [class*="headerActions"] button').filter({ hasText: /^Списать$/ }).first()
  await trigger.waitFor({ state: 'visible', timeout: 15000 })
  await trigger.click()
  await settle(page, 500)
  await page.getByRole('dialog', { name: /Списание/ }).waitFor({ state: 'visible', timeout: 10000 })
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
const [name, value] = cookie.split('=')
await context.addCookies([{ name, value, url: BASE }])
const page = await context.newPage()

console.log('journal 1440 light', writeoffs)
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(writeoffs, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'journal-1440')

await openWriteOffModal(page)
await settle(page, 600)
const dialog = page.getByRole('dialog', { name: /Списание/ })
await dialog.getByRole('button', { name: /Найти позицию|Выбрать позицию/ }).click()
await settle(page, 500)
const pick = dialog.locator('button').filter({ hasText: /шт\./ }).first()
await pick.waitFor({ state: 'visible', timeout: 10000 })
await pick.click()
await settle(page, 400)
await dialog.getByRole('button', { name: 'Увял' }).click()
await settle(page, 300)
await shot(page, 'modal-1440')
await page.keyboard.press('Escape')
await settle(page, 300)

await forceDark(page)
await shot(page, 'journal-1440-light')

console.log('stock hover 1440', sklad)
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(sklad, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
const spoilRow = page.locator('[data-flower-row]').filter({ hasText: /Тюльпан|Списать/ }).first()
await spoilRow.waitFor({ state: 'visible', timeout: 10000 })
await spoilRow.hover()
await settle(page, 400)
await spoilRow.locator('button', { hasText: 'Списать' }).first().waitFor({ state: 'visible', timeout: 5000 })
await shot(page, 'stock-hover-1440')

console.log('journal 390')
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(writeoffs, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'journal-390')

await browser.close()
console.log('done')
