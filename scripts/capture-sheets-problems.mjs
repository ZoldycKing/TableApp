import { chromium } from 'playwright'
import { mkdir, copyFile, readFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT = path.join(ROOT, 'artifacts/sheets-problems')
const ART = '/opt/cursor/artifacts'
const KNIGA = path.join(ROOT, 'packages/import/fixtures/kniga.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-fix-shot/session.txt', 'utf8')).trim()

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

async function openSheets(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
  await page.locator('input[type="file"]').setInputFiles(KNIGA)
  await page.getByText('Пропущено:').waitFor({ timeout: 60_000 })
  for (const name of ['Итоги', 'Ошибки']) {
    const row = page.locator('li').filter({ has: page.getByRole('checkbox', { name: new RegExp(`^${name}$`) }) }).first()
    const box = row.getByRole('checkbox').first()
    if ((await box.getAttribute('aria-checked')) !== 'true') await box.click()
  }
  await page.getByText('Найдено').first().waitFor({ timeout: 30_000 })
}

const browser = await chromium.launch({ headless: true })

{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await openSheets(page)
  await shot(page, 'sheets-problems-1440')
  await page.getByRole('button', { name: 'Проверить выбранные данные' }).click()
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
  await shot(page, 'sheets-check-sticky-1440')
  await page.getByRole('button', { name: 'К листам' }).click().catch(() => {})
  await page.getByText('Найдено').first().waitFor({ timeout: 30_000 })

  await page.getByRole('button', { name: 'Исправить автоматически' }).click()
  await page.getByRole('status').filter({ hasText: 'Исправлено' }).waitFor({ timeout: 60_000 })
  await shot(page, 'sheets-autofixed-1440')
  await context.close()
}

{
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await openSheets(page)
  await forceDark(page)
  await shot(page, 'sheets-problems-dark-1440')
  await context.close()
}

{
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await openSheets(page)
  await shot(page, 'sheets-problems-390')
  await context.close()
}

await browser.close()
console.log('готово')
