/**
 * PR3a screenshots: row checkboxes, bulk bar, column menu, resize, freeze, filtered count.
 * Env: SESSION, TABLE, BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) { console.error('SESSION required'); process.exit(1) }

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-grid-select-bulk'
await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function openGrid(page) {
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await page.waitForTimeout(500)
}

/** Do not mutate <html> attrs React owns — that causes hydration «1 Issue» overlays. */
async function enableDark(page) {
  await page.evaluate(() => {
    const host = document.body
    host.setAttribute('data-brand-scope', '')
    host.setAttribute('data-scheme', 'dark')
    host.style.colorScheme = 'dark'
    host.style.background = 'var(--sc-bg-page)'
    host.style.color = 'var(--sc-text)'
  })
  await page.waitForTimeout(80)
}

async function noIssue(page) {
  return page.evaluate(() => {
    const root = document.querySelector('nextjs-portal')?.shadowRoot
    if (!root) return true
    const text = (root.textContent || '').replace(/\s+/g, ' ')
    if (/\b\d+\s+Issue/i.test(text)) return false
    const toast = root.querySelector('[data-nextjs-toast], [data-next-badge]')
    if (!toast) return true
    const r = toast.getBoundingClientRect()
    if (r.width > 2 && r.height > 2 && /Issue/i.test(toast.textContent || '')) return false
    return true
  })
}

async function shot(page, name) {
  const ok = await noIssue(page)
  if (!ok) throw new Error(`Next overlay before ${name}`)
  const file = `${OUT}/tbl-pr3a-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  const after = await noIssue(page)
  console.log('shot', name, after ? 'ok' : 'ISSUE')
  if (!after) throw new Error(`Next overlay on ${name}`)
}

async function selectTwo(page) {
  const row1 = page.getByRole('checkbox', { name: /Выбрать строку 1|Снять выбор строки 1/ })
  await row1.first().click({ force: true })
  const row2 = page.getByRole('checkbox', { name: /Выбрать строку 2|Снять выбор строки 2/ })
  if (await row2.count()) {
    await row2.first().click({ force: true, modifiers: ['Shift'] }).catch(async () => {
      await row2.first().click({ force: true })
    })
  }
  try {
    await page.getByText(/Выбрано 2/).waitFor({ timeout: 2500 })
    return
  } catch {
    /* fall through */
  }
  if (await page.getByRole('checkbox', { name: 'Выбрать строку 2' }).count()) {
    await page.getByRole('checkbox', { name: 'Выбрать строку 2' }).click({ force: true })
  }
  try {
    await page.getByText(/Выбрано 2/).waitFor({ timeout: 2500 })
    return
  } catch {
    await page.getByRole('checkbox', { name: 'Выбрать все строки' }).click({ force: true })
    await page.getByText(/Выбрано/).waitFor({ timeout: 5000 })
  }
}

const browser = await chromium.launch({ headless: true })
const session = SESSION

// rows-hover-checkbox
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  const row = page.locator('tbody tr').filter({ has: page.locator('td[role=gridcell]') }).first()
  await row.hover()
  await page.waitForTimeout(200)
  await shot(page, 'rows-hover-checkbox')
  await ctx.close()
}

// rows-selected-bulkbar
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await page.waitForTimeout(250)
  await shot(page, 'rows-selected-bulkbar')
  await ctx.close()
}

// rows-selected-bulkbar dark
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await enableDark(page)
  await page.waitForTimeout(250)
  await shot(page, 'rows-selected-bulkbar-dark')
  await ctx.close()
}

// bulkbar-status-open
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await page.getByRole('button', { name: 'Изменить статус' }).click()
  await page.getByRole('listbox').waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
  await shot(page, 'bulkbar-status-open')
  await ctx.close()
}

async function openBulkEdit(page) {
  const edit = page.locator('[aria-label="Массовые действия"]').getByRole('button', { name: /Изменить поле|^Поле$/ })
  await edit.click()
  await page.getByRole('dialog', { name: 'Изменить поле' }).waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
}

// bulk-edit-field-open
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await openBulkEdit(page)
  await shot(page, 'bulk-edit-field-open')
  await ctx.close()
}

// bulk-edit-field-open dark
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await enableDark(page)
  await openBulkEdit(page)
  await shot(page, 'bulk-edit-field-open-dark')
  await ctx.close()
}

// bulk-edit-confirm (>threshold via capture hook)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await page.evaluate(() => { window.__tableappBulkConfirmAt = 1 })
  await openBulkEdit(page)
  await page.getByRole('dialog', { name: 'Изменить поле' }).getByRole('button', { name: /Применить к/ }).click()
  await page.getByRole('heading', { name: /Изменить \d+ запис/ }).waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'bulk-edit-confirm')
  await page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: /Изменить \d+ запис/ }) }).getByRole('button', { name: 'Отмена' }).click()
  await ctx.close()
}

// bulk-edit-undo-toast
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await openBulkEdit(page)
  // Keep default first field; set a text value if the value control is a textbox.
  const valueBox = page.getByRole('dialog', { name: 'Изменить поле' }).locator('input, textarea').first()
  if (await valueBox.count()) {
    await valueBox.fill('Массовая правка')
  }
  await page.getByRole('button', { name: /Применить к/ }).click()
  await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 8000 })
  await page.waitForTimeout(200)
  await shot(page, 'bulk-edit-undo-toast')
  await page.getByRole('button', { name: 'Отменить' }).click()
  await page.waitForTimeout(400)
  await ctx.close()
}

// bulkbar-390
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await selectTwo(page)
  await page.waitForTimeout(250)
  const box = await page.locator('[aria-label="Массовые действия"]').boundingBox()
  if (!box) throw new Error('bulk bar missing on 390')
  if (box.x < -1 || box.x + box.width > 391) throw new Error(`bulk bar overflows 390: ${JSON.stringify(box)}`)
  await shot(page, 'bulkbar-390')
  await ctx.close()
}

// column-menu-open
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.locator('th[role=columnheader] button[aria-haspopup=menu]').first().click({ force: true })
  await page.getByRole('menu').waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'column-menu-open')
  await ctx.close()
}

// column-menu-open dark
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await enableDark(page)
  await page.locator('th[role=columnheader] button[aria-haspopup=menu]').first().click({ force: true })
  await page.getByRole('menu').waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'column-menu-open-dark')
  await ctx.close()
}

// column-resize
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  const handle = page.locator('th[role=columnheader] [role=separator]').first()
  const box = await handle.boundingBox()
  if (!box) throw new Error('no resize handle')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + 80, box.y + box.height / 2, { steps: 8 })
  await page.waitForTimeout(120)
  await shot(page, 'column-resize')
  await page.mouse.up()
  await ctx.close()
}

// frozen-scroll-1024 (also shows search + Новая запись row)
{
  const ctx = await browser.newContext({ viewport: { width: 1024, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  const searchBox = await page.getByRole('searchbox', { name: 'Поиск по записям' }).boundingBox()
  const addBtn = await page.getByRole('button', { name: 'Новая запись' }).boundingBox()
  if (!searchBox || !addBtn) throw new Error('search/add missing')
  if (Math.abs(searchBox.y - addBtn.y) > 8) throw new Error(`search/add not aligned: ${searchBox.y} vs ${addBtn.y}`)
  await page.locator('[role=grid]').evaluate(el => { el.scrollLeft = 280 })
  await page.waitForTimeout(250)
  await shot(page, 'frozen-scroll-1024')
  await ctx.close()
}

// filtered-count
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.getByText(/Показано|запис/).first().waitFor({ timeout: 5000 })
  await shot(page, 'filtered-count')
  await ctx.close()
}

console.log('self-check done')
await browser.close()
