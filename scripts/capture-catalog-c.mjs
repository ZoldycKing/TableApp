/**
 * Скриншоты каталога C: значения на шаге «Проверка».
 * Viewport: 1440 / 390 / dark 1440 + autofixed.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/import-catalog-c')
const ART = '/opt/cursor/artifacts'
const VALUES = path.join(ROOT, 'packages/import/fixtures/values.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  await copyFile(file, path.join(ART, `${name}.png`))
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openValues(page) {
  await page.locator('input[type="file"]').setInputFiles(VALUES)
  await page.getByText(/проблем/i).first().waitFor({ timeout: 60_000 })
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark'
      for (const el of document.querySelectorAll('[data-scheme]')) el.setAttribute('data-scheme', 'light')
    })
    await page.waitForTimeout(200)
  }
  await run(page)
  await context.close()
}

const browser = await chromium.launch({ headless: true })
try {
  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openValues(page)
    await page.getByRole('button', { name: /Ещё \d+/ }).waitFor({ timeout: 10_000 }).catch(() => {})
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'catalog-values-1440')
    await shot(page, 'catalog-values-more-1440')
  })

  await withPage(browser, { width: 390, height: 844 }, 'light', async (page) => {
    await openValues(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'catalog-values-390')
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'dark', async (page) => {
    await openValues(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'catalog-values-dark-1440')
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openValues(page)
    const autofix = page.getByRole('button', { name: 'Исправить автоматически' })
    if (await autofix.isVisible().catch(() => false)) {
      await autofix.click()
      await page.getByText(/исправлен/i).first().waitFor({ timeout: 60_000 }).catch(() => {})
      await page.waitForTimeout(500)
    }
    await shot(page, 'catalog-values-autofixed-1440')
  })

  // Password dropzone secondary button (мелочь из брифа).
  const PASSWORD = path.join(ROOT, 'packages/import/fixtures/password.xls')
  await withPage(browser, { width: 1440, height: 900 }, 'light', async (page) => {
    await page.locator('input[type="file"]').setInputFiles({
      name: 'secret.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: await readFile(PASSWORD),
    })
    await page.getByRole('button', { name: 'Выбрать другой файл' }).waitFor({ timeout: 30_000 })
    await shot(page, 'catalog-values-drop-error-1440')
  })
} finally {
  await browser.close()
}

console.log('done →', OUT)
