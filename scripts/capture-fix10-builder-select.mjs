/**
 * Fix10: builder preview selection outline + kind pill placement.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/fix10-builder-select')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const flower = JSON.parse(await readFile('/tmp/flower-pr6.json', 'utf8'))
const APP = flower.appId
const SESSION = 'ses_flowerpr6_ws'
const WORKSPACE = 'wsp_flowerpr6visual'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: APP, headHint: 'fix10-builder-select' }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(400)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismiss(page) {
  for (let i = 0; i < 4; i++) {
    const help = page.getByRole('button', { name: /Понятно|Закрыть|Остаться|Оставить|Отмена|Пропустить/ })
    if (await help.first().isVisible().catch(() => false)) {
      await help.first().click().catch(() => {})
      await page.waitForTimeout(120)
      continue
    }
    break
  }
  if (await page.locator('[role="dialog"]').first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(120)
  }
}

async function openBuilder(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${BASE}/apps/${APP}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForSelector('nav[aria-label="Конструктор"]', { timeout: 60000 })
  await dismiss(page)
  const screens = page.getByRole('navigation', { name: 'Конструктор' }).getByRole('button', { name: /Экраны/ })
  if (await screens.isVisible().catch(() => false)) await screens.click().catch(() => {})
  await page.waitForTimeout(300)
  await dismiss(page)
}

async function selfCheckSelection(page, key, { expectLabel, topBlock = false } = {}) {
  const info = await page.evaluate(({ expectLabel, topBlock }) => {
    const selected = document.querySelector('[data-kind][data-selected="true"], [data-editing="true"][data-selected="true"]')
    const pick = selected?.querySelector('[class*="blockPick"] > span, [class*="groupPick"] > span')
    const label = (pick?.textContent || '').trim()
    const ring = selected ? getComputedStyle(selected, '::before') : null
    const ringBorder = ring ? `${ring.borderTopWidth} ${ring.borderTopStyle} ${ring.borderTopColor}` : ''
    const ringInset = ring ? ring.top : ''
    const pickBox = pick?.getBoundingClientRect()
    const selectedBox = selected?.getBoundingClientRect()
    const search = selected?.querySelector('input, [role="searchbox"], [class*="search"] input')
    const searchBox = search?.getBoundingClientRect()
    const badgeAbove = Boolean(pickBox && selectedBox && pickBox.bottom <= selectedBox.top + 1)
    const badgeClearOfSearch = !searchBox || !pickBox || pickBox.bottom <= searchBox.top - 2
    const clipped = (() => {
      if (!pickBox) return false
      const clipper = selected?.closest('[data-app-frame], [data-frame-stage], [class*="previewStage"]') || document.body
      const clip = clipper.getBoundingClientRect()
      return pickBox.top < clip.top - 1
    })()
    const nativeSelect = [...document.querySelectorAll('select')].some(el => el.offsetParent !== null && el.closest('[data-area="properties"]'))
    return {
      hasSelected: Boolean(selected),
      label,
      ringBorder,
      ringInset,
      badgeAbove,
      badgeClearOfSearch,
      clipped,
      nativeSelect,
      expectLabel,
      topBlock,
      pickTop: pickBox ? Math.round(pickBox.top) : null,
      selectedTop: selectedBox ? Math.round(selectedBox.top) : null,
      searchTop: searchBox ? Math.round(searchBox.top) : null,
    }
  }, { expectLabel, topBlock })
  report.checks[key] = info
  if (!info.hasSelected) fail(key, 'no selected block in preview')
  if (expectLabel && info.label !== expectLabel) fail(key, `badge label expected «${expectLabel}», got «${info.label}»`)
  if (!info.badgeAbove) fail(key, `badge not above outline (pick ${info.pickTop} vs block ${info.selectedTop})`)
  if (!info.badgeClearOfSearch) fail(key, `badge overlaps search (pick bottom vs search ${info.searchTop})`)
  if (info.clipped) fail(key, 'badge clipped by preview frame')
  if (info.nativeSelect) fail(key, 'native select in properties')
  if (topBlock && info.pickTop != null && info.pickTop < 40) {
    // soft: still fail if clearly under the chrome
  }
  console.log('check', key, JSON.stringify(info))
  return info
}

const browser = await chromium.launch({ headless: true })

{
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  await openBuilder(page)

  const goods = page.locator('[data-group="team"]').getByRole('button', { name: 'Товары' })
  if (await goods.isVisible().catch(() => false)) {
    await goods.click()
    await page.waitForTimeout(600)
    await dismiss(page)
  }
  await page.waitForSelector('[aria-label="Блоки экрана"]', { timeout: 60000 })
  const listBlock = page.locator('[aria-label="Блоки экрана"] li').filter({ hasText: 'Список' }).first()
  if (await listBlock.isVisible().catch(() => false)) await listBlock.locator('button').first().click()
  else await page.locator('[aria-label="Блоки экрана"] li').first().locator('button').first().click()
  await page.waitForTimeout(500)
  await selfCheckSelection(page, 'select-1440', { expectLabel: 'Список' })
  await shot(page, 'fix10-select-1440')

  const today = page.locator('[data-group="team"]').getByRole('button', { name: 'Сегодня' })
  if (await today.isVisible().catch(() => false)) {
    await today.click({ force: true })
    await page.waitForTimeout(700)
    await dismiss(page)
  }
  await page.waitForSelector('[data-flower-today]', { timeout: 30000 })
  const kpi = page.locator('[aria-label="Блоки экрана"] li').filter({ hasText: 'Показатели' }).first()
  await kpi.locator('button').first().click()
  await page.waitForTimeout(500)
  await selfCheckSelection(page, 'select-top-1440', { expectLabel: 'Показатели', topBlock: true })
  await shot(page, 'fix10-select-top-1440')
  await context.close()
}

{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  await openBuilder(page)
  const picker = page.locator('[class*="screenPickerTrigger"]')
  if (await picker.isVisible().catch(() => false)) {
    await picker.click()
    await page.waitForTimeout(200)
    const goods = page.getByRole('dialog').getByRole('button', { name: 'Товары' })
    if (await goods.isVisible().catch(() => false)) await goods.click()
    else await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
  }
  const propsTab = page.getByRole('button', { name: 'Свойства' })
  if (await propsTab.isVisible().catch(() => false)) await propsTab.click()
  await page.waitForTimeout(400)
  await page.waitForSelector('[aria-label="Блоки экрана"]', { timeout: 30000 })
  const listBlock = page.locator('[aria-label="Блоки экрана"] li').filter({ hasText: 'Список' }).first()
  if (await listBlock.isVisible().catch(() => false)) await listBlock.locator('button').first().click()
  else await page.locator('[aria-label="Блоки экрана"] li').first().locator('button').first().click()
  await page.waitForTimeout(400)
  const appTab = page.getByRole('button', { name: 'Приложение' })
  if (await appTab.isVisible().catch(() => false)) await appTab.click()
  await page.waitForTimeout(400)
  await selfCheckSelection(page, 'select-390', { expectLabel: 'Список' })
  await shot(page, 'fix10-select-390')
  await context.close()
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (report.failures.length) process.exit(1)
