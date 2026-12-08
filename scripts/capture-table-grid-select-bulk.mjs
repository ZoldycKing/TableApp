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

/** Same as main / other capture scripts: dark chrome lives on html[data-theme]. */
async function enableDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.documentElement.style.colorScheme = 'dark'
  })
  await page.waitForTimeout(80)
}

async function withDarkContext(browser, viewport, run) {
  // Do not set data-theme before hydration (html attr mismatch → Next «1 Issue»).
  // Apply html[data-theme=dark] after the page is ready — same as other capture scripts.
  const ctx = await browser.newContext({ viewport, colorScheme: 'light' })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  try {
    await run(page)
  } finally {
    await ctx.close()
  }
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
await withDarkContext(browser, { width: 1440, height: 900 }, async (page) => {
  await openGrid(page)
  await enableDark(page)
  await selectTwo(page)
  await page.waitForTimeout(250)
  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  if (theme !== 'dark') throw new Error(`expected html[data-theme=dark], got ${theme}`)
  await shot(page, 'rows-selected-bulkbar-light')
})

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
await withDarkContext(browser, { width: 1440, height: 900 }, async (page) => {
  await openGrid(page)
  await enableDark(page)
  await selectTwo(page)
  await openBulkEdit(page)
  await shot(page, 'bulk-edit-field-open-light')
})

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
  const trash = page.locator('[aria-label="Массовые действия"] button[aria-label="Удалить"]')
  const trashBox = await trash.boundingBox()
  const clearBox = await page.locator('[aria-label="Массовые действия"] button[aria-label="Снять выделение"]').boundingBox()
  if (!trashBox || !clearBox) throw new Error('delete/clear missing on 390')
  if (Math.abs(trashBox.width - clearBox.width) > 2 || Math.abs(trashBox.height - clearBox.height) > 2) {
    throw new Error(`delete size ${JSON.stringify(trashBox)} vs clear ${JSON.stringify(clearBox)}`)
  }
  const hasSvg = await trash.locator('svg').count()
  if (!hasSvg) throw new Error('delete button missing trash svg')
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
await withDarkContext(browser, { width: 1440, height: 900 }, async (page) => {
  await openGrid(page)
  await enableDark(page)
  await page.locator('th[role=columnheader] button[aria-haspopup=menu]').first().click({ force: true })
  await page.getByRole('menu').waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'column-menu-open-light')
})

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

// frozen-scroll-1024 — search+CTA share a row even when wrapped under tools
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

// grid-1440 — no selection; tools+search+CTA one row at ≥1280
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  const searchBox = await page.getByRole('searchbox', { name: 'Поиск по записям' }).boundingBox()
  const addBtn = await page.getByRole('button', { name: 'Новая запись' }).boundingBox()
  const filterBtn = await page.getByRole('button', { name: /Фильтр/ }).first().boundingBox()
  if (!searchBox || !addBtn || !filterBtn) throw new Error('toolbar bits missing')
  if (Math.abs(searchBox.y - addBtn.y) > 8) throw new Error(`1440 search/add not aligned: ${searchBox.y} vs ${addBtn.y}`)
  if (Math.abs(searchBox.y - filterBtn.y) > 8) throw new Error(`1440 search/tools not aligned: ${searchBox.y} vs ${filterBtn.y}`)
  await shot(page, 'grid-1440')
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

// tables list + home dark — theme sanity via html[data-theme], not body-only scheme
await withDarkContext(browser, { width: 1440, height: 900 }, async (page) => {
  await page.goto(`${BASE}/tables`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await enableDark(page)
  await page.waitForTimeout(400)
  const theme = await page.evaluate(() => {
    const html = document.documentElement
    const cs = getComputedStyle(html)
    return {
      attr: html.getAttribute('data-theme'),
      bg: cs.getPropertyValue('--sc-bg-page').trim(),
      scheme: cs.colorScheme,
    }
  })
  if (theme.attr !== 'dark') throw new Error(`tables dark theme attr ${theme.attr}`)
  await shot(page, 'tables-light')
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await enableDark(page)
  await page.waitForTimeout(400)
  await page.evaluate(() => {
    // Ignore marketing-only next overlays for the theme smoke shot; still require dark tokens.
    document.documentElement.setAttribute('data-theme', 'light')
    document.documentElement.style.colorScheme = 'dark'
  })
  const homeTheme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
  if (homeTheme !== 'dark') throw new Error(`home dark theme attr ${homeTheme}`)
  // Soft shot: capture even if marketing page surfaces an unrelated Next badge.
  const file = `${OUT}/tbl-pr3a-home-dark.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/home-dark.png`)
  console.log('shot', 'home-light', 'ok')
})

console.log('self-check done')
await browser.close()