#!/usr/bin/env node
/**
 * Flower PR3 review screenshots:
 * list 1440 light+dark, list 390,
 * editor 1440 top (name visible), editor 1440 with 3+ rows + summary,
 * editor 390, editor dark 1440,
 * stock hover 1440, write-off modal 1440.
 */
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

const fixture = JSON.parse(readFileSync('/tmp/flower-pr3.json', 'utf8'))
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const outDir = join(process.cwd(), 'artifacts/flower-shop-pr3')
const artDir = '/opt/cursor/artifacts'
mkdirSync(outDir, { recursive: true })
mkdirSync(artDir, { recursive: true })

const cookie = fixture.ownerCookie
const sklad = fixture.skladUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const writeoffs = fixture.writeoffsUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
const bouquets = fixture.bouquetsUrl.replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)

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
  copyFileSync(path, join(artDir, `flower-pr3-${file}`))
  copyFileSync(path, join(artDir, file))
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

async function openBouquetEditor(page) {
  const trigger = page.locator('[class*="purchaseToolbarEnd"] button, [class*="headerActions"] button').filter({ hasText: /Новый букет/ }).first()
  await trigger.waitFor({ state: 'visible', timeout: 15000 })
  await trigger.click()
  await settle(page, 500)
  const dialog = page.locator('[role="dialog"]').filter({ hasText: /Название|Состав|Новый букет/ }).first()
  await dialog.waitFor({ state: 'visible', timeout: 10000 })
  return dialog
}

async function fillComposition(dialog, page, count = 3) {
  await dialog.getByPlaceholder(/Классика|Например/).fill('Демо букет PR3')
  for (let i = 0; i < count; i += 1) {
    const add = dialog.getByRole('button', { name: /Добавить позицию/ }).first()
    await add.click()
    await settle(page, 500)
    const pick = dialog.locator('button[class*="purchasePick"]:not([disabled])').first()
    await pick.waitFor({ state: 'visible', timeout: 10000 })
    await pick.click()
    await settle(page, 400)
  }
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext()
const [name, value] = cookie.split('=')
await context.addCookies([{ name, value, url: BASE }])
const page = await context.newPage()

console.log('bouquets 1440 light', bouquets)
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(bouquets, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'bouquets-1440')

{
  const dialog = await openBouquetEditor(page)
  await dialog.getByPlaceholder(/Классика|Например/).waitFor({ state: 'visible' })
  await dialog.getByPlaceholder(/Классика|Например/).scrollIntoViewIfNeeded()
  await settle(page, 200)
  await shot(page, 'editor-1440-top')
  await shot(page, 'editor-1440-empty')
  const earlyError = await dialog.getByText(/Добавьте хотя бы одну позицию/).count()
  console.log('fresh empty red error count', earlyError)
  await fillComposition(dialog, page, 3)
  await settle(page, 400)
  const summary = dialog.locator('[class*="flowerBouquetSummary"]').first()
  await summary.waitFor({ state: 'visible', timeout: 5000 })
  await summary.scrollIntoViewIfNeeded()
  await settle(page, 200)
  console.log('editor lines', await dialog.locator('[class*="flowerBouquetLine"]').count())
  await shot(page, 'editor-1440')
  await page.keyboard.press('Escape')
  await settle(page, 300)
}

await forceDark(page)
await shot(page, 'bouquets-1440-light')
{
  const dialog = await openBouquetEditor(page)
  await fillComposition(dialog, page, 3)
  await settle(page, 400)
  await dialog.locator('[class*="flowerBouquetSummary"]').first().scrollIntoViewIfNeeded()
  await settle(page, 200)
  await shot(page, 'editor-1440-light')
  await page.keyboard.press('Escape')
  await settle(page, 300)
}

console.log('bouquets 390')
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(bouquets, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
await shot(page, 'bouquets-390')

{
  const dialog = await openBouquetEditor(page)
  await fillComposition(dialog, page, 3)
  await settle(page, 400)
  await dialog.evaluate(node => {
    const body = node.querySelector('[class*="orderActionBody"]') || node
    if (body instanceof HTMLElement) body.scrollTop = 0
  })
  await dialog.getByPlaceholder(/Классика|Например/).scrollIntoViewIfNeeded()
  await settle(page, 200)
  await shot(page, 'editor-390')
  await page.keyboard.press('Escape')
  await settle(page, 300)
}

console.log('stock hover 1440', sklad)
await page.setViewportSize({ width: 1440, height: 900 })
await page.goto(sklad, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
const spoilRow = page.locator('[data-flower-row]').filter({ hasText: /Тюльпан/ }).first()
await spoilRow.waitFor({ state: 'visible', timeout: 10000 })
await spoilRow.hover()
await settle(page, 400)
await spoilRow.locator('button', { hasText: 'Списать' }).first().waitFor({ state: 'visible', timeout: 5000 })
await shot(page, 'stock-hover-1440')

console.log('writeoff modal 1440', writeoffs)
await page.goto(writeoffs, { waitUntil: 'networkidle' })
await settle(page)
await forceLight(page)
const wo = page.locator('[class*="purchaseToolbarEnd"] button, [class*="headerActions"] button').filter({ hasText: /^Списать$/ }).first()
await wo.click()
await settle(page, 500)
await page.getByRole('dialog', { name: /Списание/ }).waitFor({ state: 'visible', timeout: 10000 })
await shot(page, 'writeoff-modal-1440')

await browser.close()
console.log('done')
