/**
 * PR5 screenshots: view tabs, totals, quick-add.
 * Env: SESSION, TABLE, BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) { console.error('SESSION required'); process.exit(1) }

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-views-totals'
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
  const file = `${OUT}/tbl-pr5-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  console.log('shot', name, 'ok')
}

async function expectGone(page, pattern) {
  const hit = page.getByText(pattern)
  if (await hit.count()) {
    const visible = await hit.first().isVisible().catch(() => false)
    if (visible) throw new Error(`Unexpected visible text matching ${pattern}`)
  }
}

async function openGrid(page, width = 1440, height = 900) {
  await page.setViewportSize({ width, height })
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'networkidle', timeout: 90000 })
  await page.getByRole('tablist', { name: 'Виды' }).waitFor({ timeout: 30000 })
  await page.waitForTimeout(400)
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(80)
  }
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

await withPage(async page => {
  await openGrid(page)
  await page.getByRole('tab', { name: /Все/ }).waitFor()
  await page.getByRole('tab', { name: /Мои/ }).waitFor()
  await page.getByRole('tab', { name: /Неоплаченные/ }).waitFor()
  await shot(page, 'views-tabs-1440')
})

await withPage(async page => {
  await openGrid(page)
  await enableDark(page)
  await shot(page, 'views-tabs-1440-light')
}, { dark: true })

await withPage(async page => {
  await openGrid(page)
  // Dirty the active view via density toggle in Вид popover, then close it.
  await page.getByRole('button', { name: /Вид/ }).click()
  await page.getByRole('dialog').waitFor({ timeout: 3000 })
  const compact = page.getByRole('radio', { name: 'Компактно' })
  const regular = page.getByRole('radio', { name: 'Обычно' })
  if (await compact.isChecked()) await regular.click()
  else await compact.click()
  await page.waitForTimeout(150)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await page.locator('[class*="dirty"]').getByRole('button', { name: 'Сохранить' }).waitFor({ timeout: 5000 })
  // No page chrome / loader; popover closed — only dirty dot + Save/Reset.
  await expectGone(page, /Загружаем строки|Назад|Далее/)
  await shot(page, 'view-unsaved-dot')
})

await withPage(async page => {
  await openGrid(page)
  await page.getByRole('button', { name: 'Сохранить текущий вид' }).click()
  await page.getByRole('heading', { name: 'Сохранить текущий вид' }).waitFor()
  await page.getByLabel('Название вида').fill('Срочные')
  await shot(page, 'save-view-modal')
  await page.getByRole('button', { name: 'Отмена' }).click()
})

await withPage(async page => {
  await openGrid(page)
  await page.getByText(/записей|запись|записи/).first().waitFor({ timeout: 5000 })
  await shot(page, 'totals-1440')
})

await withPage(async page => {
  await openGrid(page)
  await page.getByRole('button', { name: /Вид/ }).click()
  await page.getByRole('dialog').waitFor({ timeout: 3000 })
  await page.getByRole('button', { name: 'Группировать по' }).click()
  await page.getByRole('option', { name: 'Статус' }).click()
  await page.waitForTimeout(200)
  await page.getByRole('grid').click({ position: { x: 40, y: 40 } })
  await page.waitForTimeout(500)
  await shot(page, 'totals-grouped')
})

await withPage(async page => {
  await openGrid(page)
  await page.getByRole('button', { name: 'Добавить строку' }).click()
  await page.locator('td[data-editing="true"] input, td[data-editing="true"] textarea, td[data-draft="true"]').first().waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'quick-add-editing')
  await page.keyboard.press('Escape')
})

await withPage(async page => {
  await openGrid(page, 390, 844)
  await page.getByRole('tab', { name: /Все/ }).waitFor()
  await shot(page, 'views-tabs-390')
}, { width: 390, height: 844 })

await withPage(async page => {
  await openGrid(page, 390, 844)
  // Prefer cards layout if toggle exists.
  const cards = page.getByRole('button', { name: /Карточк/ })
  if (await cards.count()) await cards.first().click()
  await page.waitForTimeout(300)
  const totals = page.getByText(/записей ·|запись ·|записи ·/)
  if (await totals.count()) await totals.first().waitFor()
  await shot(page, 'mobile-totals-390')
}, { width: 390, height: 844 })

console.log('self-check done')
await browser.close()
