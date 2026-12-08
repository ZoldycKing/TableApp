import { chromium } from 'playwright'
import { mkdir, copyFile, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/sheets-problems')
const ART = '/opt/cursor/artifacts'
const KNIGA = path.join(ROOT, 'packages/import/fixtures/kniga.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

/** Только видимая область: full-page сдвигает sticky/fixed элементы и ломает проверку. */
async function shot(page, name) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  await copyFile(file, path.join(ART, `${name}.png`))
  console.log('ok', name)
}

async function layout(page, label) {
  const data = await page.evaluate(() => {
    const rail = document.getElementById('platform-sidebar')
    const header = document.querySelector('header[class*="md:hidden"]')
    const rect = (el) => {
      if (!el) return null
      const r = el.getBoundingClientRect()
      return { top: Math.round(r.top), left: Math.round(r.left), height: Math.round(r.height) }
    }
    return {
      scrollY: Math.round(window.scrollY),
      railRect: rect(rail),
      railBg: rail ? getComputedStyle(rail).backgroundColor : null,
      mobileHeaderRect: rect(header),
      htmlColorScheme: getComputedStyle(document.documentElement).colorScheme,
    }
  })
  console.log(label, JSON.stringify(data))
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openSheets(page) {
  await dismissHelp(page)
  await page.locator('input[type="file"]').setInputFiles(KNIGA)
  await page.getByText('Пропущено:').waitFor({ timeout: 60_000 })
  for (const name of ['Итоги', 'Ошибки']) {
    const row = page.locator('li').filter({ has: page.getByRole('checkbox', { name: new RegExp(`^${name}$`) }) }).first()
    const box = row.getByRole('checkbox').first()
    if ((await box.getAttribute('aria-checked')) !== 'true') await box.click()
  }
  await page.getByText('Найдено').first().waitFor({ timeout: 30_000 })
}

async function autofix(page) {
  await page.getByRole('button', { name: 'Исправить автоматически' }).click()
  await page.getByRole('status').filter({ hasText: 'Исправлено' }).waitFor({ timeout: 60_000 })
}

/** План с блоком совпадений: при необходимости один раз загружаем листы, чтобы таблицы с такими именами появились. */
async function openPlanWithClash(page) {
  const clash = page.getByRole('radiogroup', { name: 'Как добавить листы с совпадающими названиями' })
  await page.getByRole('button', { name: 'Проверить выбранные данные' }).click()
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
  if (await clash.isVisible().catch(() => false)) return
  await page.getByRole('button', { name: /^Загрузить/ }).first().click()
  await page.getByRole('heading', { name: 'Результат загрузки' }).waitFor({ timeout: 120_000 }).catch(() => {})
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await openSheets(page)
  await autofix(page)
  await page.getByRole('button', { name: 'Проверить выбранные данные' }).click()
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
  await clash.waitFor({ state: 'visible', timeout: 20_000 })
}

async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark'
    document.documentElement.style.colorScheme = 'dark'
    for (const el of document.querySelectorAll('[data-scheme]')) {
      if (el.getAttribute('data-scheme') !== 'light') el.setAttribute('data-scheme', 'light')
    }
  })
  await page.waitForTimeout(350)
}

const browser = await chromium.launch({ headless: true })

async function newPage(viewport) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  return { context, page }
}

{
  const { context, page } = await newPage({ width: 1440, height: 1000 })
  await openSheets(page)
  await layout(page, 'problems-1440')
  await shot(page, 'sheets-problems-1440')
  await autofix(page)
  await layout(page, 'autofixed-1440')
  await shot(page, 'sheets-autofixed-1440')
  await context.close()
}

{
  const { context, page } = await newPage({ width: 390, height: 844 })
  await openSheets(page)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.waitForTimeout(300)
  await layout(page, 'problems-390-top')
  await shot(page, 'sheets-problems-390-top')
  await page.evaluate(() => window.scrollTo(0, 900))
  await page.waitForTimeout(300)
  await layout(page, 'problems-390-scrolled')
  await shot(page, 'sheets-problems-390-scrolled')
  await context.close()
}

{
  const { context, page } = await newPage({ width: 1440, height: 1000 })
  await openSheets(page)
  await forceDark(page)
  await layout(page, 'light-1440')
  await shot(page, 'sheets-problems-dark-1440')
  await context.close()
}

{
  const { context, page } = await newPage({ width: 1440, height: 1000 })
  await openSheets(page)
  await autofix(page)
  await openPlanWithClash(page)
  await shot(page, 'name-clash-1440-before')
  await page.locator('label', { hasText: 'Добавить строки в существующие' }).click()
  await page.getByText(/Строки запишутся в существующие таблицы/).waitFor({ timeout: 20_000 })
  await shot(page, 'name-clash-1440-after')
  await context.close()
}

{
  const { context, page } = await newPage({ width: 390, height: 844 })
  await openSheets(page)
  await autofix(page)
  await openPlanWithClash(page)
  await page.getByRole('radiogroup', { name: 'Как добавить листы с совпадающими названиями' }).evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.waitForTimeout(300)
  await shot(page, 'name-clash-390')
  await context.close()
}

await browser.close()
console.log('готово')
