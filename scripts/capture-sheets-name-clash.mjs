import { chromium } from 'playwright'
import { mkdir, copyFile, readFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'artifacts/sheets-problems')
const ART = '/opt/cursor/artifacts'
const KNIGA = path.join(ROOT, 'packages/import/fixtures/kniga.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function shot(page, name) {
  await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur() })
  await page.waitForTimeout(150)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: true })
  await copyFile(file, path.join(ART, `${name}.png`))
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openSheetsWithProblems(page) {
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

async function autofixAndCheck(page) {
  const auto = page.getByRole('button', { name: 'Исправить автоматически' })
  if (await auto.isVisible().catch(() => false)) {
    await auto.click()
    await page.getByRole('status').filter({ hasText: 'Исправлено' }).waitFor({ timeout: 60_000 }).catch(() => {})
  }
  await page.getByRole('button', { name: 'Проверить выбранные данные' }).click()
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
}

const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
const page = await context.newPage()

// 1) Seed tables if needed: import once to completion.
await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
await openSheetsWithProblems(page)
await autofixAndCheck(page)

const clashGroup = page.getByRole('group', { name: 'Как поступить с совпадающими названиями' })
let hasClash = await clashGroup.isVisible().catch(() => false)

if (!hasClash) {
  // Finish this import so table names exist, then re-import.
  const upload = page.getByRole('button', { name: /Загрузить/ }).first()
  await upload.click()
  await page.getByText(/Результат загрузки|Данные в Scatta|Таблица|Готово/).first().waitFor({ timeout: 120_000 })
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await openSheetsWithProblems(page)
  await autofixAndCheck(page)
  hasClash = await clashGroup.isVisible().catch(() => false)
}

if (!hasClash) {
  console.error('name-clash buttons not visible after seed+reimport')
  // Still shoot check step for debugging
  await shot(page, 'sheets-name-clash-1440-missing')
  await browser.close()
  process.exit(1)
}

const rename = page.getByRole('button', { name: 'Добавить (2) к названию' })
const append = page.getByRole('button', { name: 'Добавить строки в существующие' })
await rename.waitFor({ state: 'visible', timeout: 10_000 })
await append.waitFor({ state: 'visible', timeout: 10_000 })

// Focus the aside so the choice is in frame; full-page shot already includes it.
await clashGroup.scrollIntoViewIfNeeded()
await shot(page, 'sheets-name-clash-1440')

// Cropped aside shot for clarity
const aside = page.locator('[class*="checkAside"]').first()
if (await aside.count()) {
  const file = path.join(OUT, 'sheets-name-clash-aside-1440.png')
  await aside.screenshot({ path: file })
  await copyFile(file, path.join(ART, 'sheets-name-clash-aside-1440.png'))
  console.log('ok sheets-name-clash-aside-1440')
}

await browser.close()
console.log('готово')
