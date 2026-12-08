/**
 * PR6 screenshots: records mode + record panel + lazy view tabs.
 * Env: SESSION, TABLE, BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) { console.error('SESSION required'); process.exit(1) }

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-records-panel'
await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function enableDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.documentElement.style.colorScheme = 'dark'
  })
  await page.waitForTimeout(80)
}

async function noIssue(page) {
  return page.evaluate(() => {
    const root = document.querySelector('nextjs-portal')?.shadowRoot
    if (!root) return true
    const text = (root.textContent || '').replace(/\s+/g, ' ')
    if (/\b\d+\s+Issue/i.test(text)) return false
    return true
  })
}

async function shot(page, name) {
  if (!(await noIssue(page))) throw new Error(`Next overlay before ${name}`)
  const file = `${OUT}/tbl-pr6-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  console.log('shot', name, 'ok')
}

async function openMode(page, mode, width = 1440, height = 900) {
  await page.setViewportSize({ width, height })
  await page.goto(`${BASE}/t/${TABLE}?mode=${mode}`, { waitUntil: 'networkidle', timeout: 90000 })
  await page.getByRole('button', { name: /Вид/ }).waitFor({ timeout: 30000 })
  await page.waitForTimeout(400)
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(60)
  }
}

async function dirtyView(page) {
  await page.getByRole('button', { name: /Вид/ }).click()
  await page.getByRole('dialog').waitFor({ timeout: 3000 })
  const compact = page.getByRole('radio', { name: 'Компактно' })
  const regular = page.getByRole('radio', { name: 'Обычно' })
  if (await compact.isChecked()) await regular.click()
  else await compact.click()
  await page.waitForTimeout(120)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(150)
  await page.getByRole('button', { name: 'Сохранить как вид' }).waitFor({ timeout: 5000 })
}

const browser = await chromium.launch({ headless: true })
async function withPage(run, opts = {}) {
  const ctx = await browser.newContext({
    viewport: { width: opts.width || 1440, height: opts.height || 900 },
    colorScheme: opts.dark ? 'dark' : 'light',
  })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  try { await run(page) } finally { await ctx.close() }
}

// --- View tabs behaviour (grid) ---
await withPage(async page => {
  await openMode(page, 'grid')
  if (await page.getByRole('tablist', { name: 'Виды' }).count()) {
    throw new Error('Expected no view tabs on a single-view table')
  }
  await shot(page, 'table-no-tabs-1440')
})

await withPage(async page => {
  await openMode(page, 'grid')
  await dirtyView(page)
  await page.getByRole('button', { name: 'Сохранить как вид' }).click()
  await page.getByRole('heading', { name: 'Сохранить текущий вид' }).waitFor()
  await page.getByLabel('Название вида').fill('Срочные')
  await page.waitForTimeout(200)
  await shot(page, 'save-as-view')
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await page.getByRole('tablist', { name: 'Виды' }).waitFor({ timeout: 8000 })
  await page.getByRole('tab', { name: /^Все/ }).waitFor()
  await page.getByRole('tab', { name: /Срочные/ }).waitFor()
  await page.waitForTimeout(200)
  await shot(page, 'user-view-tabs')
})

// --- Records panel (existing PR6 shots) ---
await withPage(async page => {
  await openMode(page, 'records')
  await page.getByRole('heading', { level: 2 }).first().waitFor({ timeout: 10000 })
  await page.getByText(/из \d+/).first().waitFor({ timeout: 5000 })
  await shot(page, 'records-1440')
})

await withPage(async page => {
  await openMode(page, 'records')
  await enableDark(page)
  await page.getByText(/из \d+/).first().waitFor({ timeout: 5000 })
  await shot(page, 'records-1440-light')
}, { dark: true })

await withPage(async page => {
  await openMode(page, 'records')
  await page.getByRole('button', { name: 'Добавить поле' }).click()
  await page.getByRole('heading', { name: 'Новое поле' }).waitFor()
  await page.getByText('Поле появится у всех записей').waitFor()
  await page.waitForTimeout(450)
  await shot(page, 'add-field-from-panel')
  await page.getByRole('button', { name: 'Отмена' }).click()
})

await withPage(async page => {
  await openMode(page, 'records')
  await page.getByRole('button', { name: 'Действия с записью' }).click()
  await page.getByRole('menuitem', { name: 'Удалить запись' }).click()
  const toast = page.getByRole('status').filter({ hasText: /Запись удалена/ })
  await toast.waitFor({ timeout: 8000 })
  const undo = page.getByRole('button', { name: 'Отменить' })
  await undo.waitFor({ timeout: 3000 })
  await page.waitForTimeout(80)
  await shot(page, 'delete-undo-toast')
  if (await undo.count()) await undo.click({ timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(300)
})

await withPage(async page => {
  await openMode(page, 'records')
  const statusGroup = page.getByRole('radiogroup', { name: /Статус/ })
  await statusGroup.waitFor({ timeout: 8000 })
  await statusGroup.scrollIntoViewIfNeeded()
  await page.waitForTimeout(100)
  await shot(page, 'status-chips-editor')
})

await withPage(async page => {
  await openMode(page, 'records', 768, 900)
  await page.getByText(/из \d+/).first().waitFor({ timeout: 5000 })
  await shot(page, 'records-768')
}, { width: 768, height: 900 })

await withPage(async page => {
  await openMode(page, 'records', 390, 844)
  const back = page.getByRole('button', { name: 'Назад' })
  if (await back.count()) await back.first().click()
  await page.getByRole('button', { name: /ООО|ИП|ЗАО/ }).first().waitFor({ timeout: 8000 })
  await shot(page, 'records-list-390')
}, { width: 390, height: 844 })

await withPage(async page => {
  await openMode(page, 'records', 390, 844)
  const back = page.getByRole('button', { name: 'Назад' })
  if (await back.count()) await back.first().click()
  await page.getByRole('button', { name: /ООО|ИП|ЗАО/ }).first().click()
  await page.getByRole('button', { name: 'Назад' }).waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
  await shot(page, 'record-open-390')
}, { width: 390, height: 844 })

console.log('self-check done')
await browser.close()
