/**
 * Fix11: preview selection pill shows block name (not type).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/fix11-builder-badge')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const flower = JSON.parse(await readFile('/tmp/flower-pr6.json', 'utf8'))
const APP = flower.appId
const SESSION = 'ses_flowerpr6_ws'
const WORKSPACE = 'wsp_flowerpr6visual'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: APP, headHint: 'fix11-builder-badge' }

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

async function selfCheck(page, key) {
  const info = await page.evaluate(() => {
    const selected = document.querySelector('[data-kind][data-selected="true"]')
    const pick = selected?.querySelector('[class*="blockPick"] > span, [class*="groupPick"] > span')
    const label = (pick?.textContent || '').trim()
    const title = pick?.getAttribute('title') || ''
    const maxWidth = pick ? getComputedStyle(pick).maxWidth : ''
    const pickBox = pick?.getBoundingClientRect()
    const selectedBox = selected?.getBoundingClientRect()
    const badgeAbove = Boolean(pickBox && selectedBox && pickBox.bottom <= selectedBox.top + 1)
    const listRow = [...document.querySelectorAll('[aria-label="Блоки экрана"] li')].find(li => li.getAttribute('data-selected') != null || li.querySelector('[aria-current="true"]'))
    const listText = (listRow?.textContent || '').replace(/\s+/g, ' ').trim()
    const nativeSelect = [...document.querySelectorAll('select')].some(el => el.offsetParent !== null && el.closest('[data-area="properties"]'))
    return {
      hasSelected: Boolean(selected),
      label,
      title,
      maxWidth,
      badgeAbove,
      listText,
      nativeSelect,
      pickWidth: pickBox ? Math.round(pickBox.width) : null,
    }
  })
  report.checks[key] = info
  if (!info.hasSelected) fail(key, 'no selected block')
  if (!info.label) fail(key, 'empty pill label')
  if (info.label === 'Список') fail(key, 'pill still shows type «Список» instead of name')
  if (!/Товары/.test(info.label) && !/Новый товар/.test(info.label)) {
    // Prefer Товары; accept any non-type name that isn't a bare kind.
    if (/^(Список|Форма|Показатели|Заголовок|Текст|Кнопка)$/.test(info.label)) {
      fail(key, `pill looks like a type label: «${info.label}»`)
    }
  }
  if (info.title !== info.label) fail(key, `title attr mismatch: «${info.title}» vs «${info.label}»`)
  if (!info.badgeAbove) fail(key, 'badge not above selection ring')
  if (info.listText && !/Список|Форма/.test(info.listText)) fail(key, `blocks list lost type subtitle: ${info.listText}`)
  if (info.nativeSelect) fail(key, 'native select in properties')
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
  await page.getByRole('list', { name: 'Блоки экрана' }).getByRole('button').filter({ hasText: /^Товары/ }).first().click()
  await page.waitForSelector('[data-kind][data-selected="true"]', { timeout: 15000 })
  await page.waitForTimeout(400)
  await selfCheck(page, 'badge-1440')
  await shot(page, 'fix11-badge-1440')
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
  await page.getByRole('list', { name: 'Блоки экрана' }).getByRole('button').filter({ hasText: /^Товары/ }).first().click()
  await page.waitForTimeout(400)
  const appTab = page.getByRole('button', { name: 'Приложение' })
  if (await appTab.isVisible().catch(() => false)) await appTab.click()
  await page.waitForTimeout(500)
  await page.waitForSelector('[data-kind][data-selected="true"]', { timeout: 15000 })
  await selfCheck(page, 'badge-390')
  await shot(page, 'fix11-badge-390')
  await context.close()
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (report.failures.length) process.exit(1)
