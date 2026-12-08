/**
 * PR2 screenshots: quick row, new-record panel, paste toast/error, delete toast.
 * Env: SESSION, TABLE (default Заявки), BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) {
  console.error('SESSION required')
  process.exit(1)
}

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-row-paste-delete'
await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function openGrid(page) {
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await page.waitForTimeout(400)
}

async function noIssue(page) {
  return page.evaluate(() => {
    const root = document.querySelector('nextjs-portal')?.shadowRoot
    if (!root) return true
    const toast = root.querySelector('[data-nextjs-toast]')
    const r = toast?.getBoundingClientRect()
    if (r && r.width > 2 && r.height > 2) {
      const text = (toast.textContent || '')
      if (/Issue/i.test(text) && !/^\s*-?\d+\s*$/.test(text.replace(/\s+/g, ' ').trim())) return false
    }
    return true
  })
}

async function shot(page, name) {
  const file = `${OUT}/tbl-pr2-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  const ok = await noIssue(page)
  console.log('shot', name, ok ? 'ok' : 'ISSUE')
  if (!ok) throw new Error(`Next overlay on ${name}`)
  return file
}

const browser = await chromium.launch({ headless: true })

// --- 1440 rest (no open-icon in #) ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await shot(page, '1440-rest')
  await ctx.close()
}

// --- 1440 row hover: trash centered, no external-link ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  const row = page.locator('tbody tr').filter({ has: page.locator('td[role=gridcell]') }).nth(1)
  await row.hover()
  await page.waitForSelector('tbody tr[data-delete-armed] button[title="Удалить строку"]', { timeout: 3000 })
  await page.waitForTimeout(150)
  await shot(page, 'row-hover')
  await ctx.close()
}

// --- 1440 light: quick-row-editing ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.getByRole('button', { name: 'Добавить строку' }).click()
  await page.waitForTimeout(500)
  // first cell should be editing
  await page.waitForSelector('td[data-editing="true"]', { timeout: 8000 })
  await shot(page, 'quick-row-editing')
  await ctx.close()
}

// --- 1440 light: side-panel-open (new) ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.getByRole('button', { name: 'Новая запись' }).first().click()
  await page.getByRole('dialog', { name: 'Новая запись' }).waitFor()
  await page.waitForTimeout(300)
  // self-check: close icon, no subtitle, single Отмена in footer
  const panelCheck = await page.evaluate(() => {
    const dialog = document.querySelector('[role=dialog]')
    const closes = [...(dialog?.querySelectorAll('button[aria-label="Закрыть"]') ?? [])].length
    const cancels = [...(dialog?.querySelectorAll('button') ?? [])].filter(b => b.textContent?.trim() === 'Отмена').length
    const sub = /Заполните поля и сохраните|Измените поля и сохраните/.test(dialog?.textContent || '')
    const paid = [...(dialog?.querySelectorAll('[role=checkbox]') ?? [])].some(el => /Оплачено/.test(el.textContent || ''))
    return { closes, cancels, sub, paid }
  })
  console.log('panel new check', panelCheck)
  if (panelCheck.closes !== 1 || panelCheck.cancels !== 1 || panelCheck.sub) throw new Error('panel chrome mismatch')
  await shot(page, 'side-panel-open')
  await ctx.close()
}

// --- 1440 light: side-panel-open-edit (existing row) ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.locator('button[title="Открыть запись"]').first().click()
  const dialog = page.getByRole('dialog')
  await dialog.waitFor()
  await page.waitForTimeout(300)
  const editCheck = await page.evaluate(() => {
    const dialog = document.querySelector('[role=dialog]')
    const title = dialog?.querySelector('h2')?.textContent?.trim() || ''
    const del = !!dialog?.querySelector('button[aria-label="Удалить"]')
    const close = !!dialog?.querySelector('button[aria-label="Закрыть"]')
    return { title, del, close, isNew: title === 'Новая запись' }
  })
  console.log('panel edit check', editCheck)
  if (editCheck.isNew || !editCheck.del || !editCheck.close) throw new Error('edit panel mismatch')
  await shot(page, 'side-panel-open-edit')
  await ctx.close()
}

// --- 1440 dark: side panel ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'light')
    document.documentElement.style.colorScheme = 'dark'
  })
  await page.getByRole('button', { name: 'Новая запись' }).first().click()
  await page.getByRole('dialog', { name: 'Новая запись' }).waitFor()
  await page.waitForTimeout(300)
  await shot(page, 'side-panel-open-light')
  await ctx.close()
}

// --- 390: side-panel-390 ---
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  await page.getByRole('button', { name: 'Новая запись' }).first().click()
  await page.getByRole('dialog', { name: 'Новая запись' }).waitFor()
  await page.waitForTimeout(300)
  await shot(page, 'side-panel-390')
  // self-check: panel not clipped under bottom chrome
  const metrics = await page.evaluate(() => {
    const dialog = document.querySelector('[role=dialog][aria-labelledby]')
    const r = dialog?.getBoundingClientRect()
    return { top: r?.top, bottom: r?.bottom, vh: innerHeight, fits: !!r && r.top >= 0 && r.bottom <= innerHeight + 1 }
  })
  console.log('390 panel metrics', metrics)
  if (!metrics.fits) throw new Error('panel clipped on 390')
  await ctx.close()
}

// --- paste-result-toast ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  // focus first data cell
  const cell = page.locator('tbody tr').first().locator('td[role=gridcell]').first()
  await cell.click()
  await page.locator('[role=grid]').focus()
  // paste 2 rows of text into first column-ish — paste TSV with two lines starting at focus
  await page.evaluate(async () => {
    const grid = document.querySelector('[role=grid]')
    const dt = new DataTransfer()
    dt.setData('text/plain', 'Вставка А\nВставка Б')
    grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForTimeout(1200)
  // wait for toast
  await page.waitForFunction(() => /Вставлено/.test(document.body.innerText), null, { timeout: 8000 }).catch(() => {})
  await shot(page, 'paste-result-toast')
  await ctx.close()
}

// --- paste-error-cell ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  // Find Сумма column index
  const headers = page.locator('thead th')
  let sumIdx = -1
  for (let i = 0; i < await headers.count(); i++) {
    if ((await headers.nth(i).innerText()).includes('Сумма')) sumIdx = i
  }
  if (sumIdx < 0) throw new Error('no Сумма column')
  // click first row sum cell, paste invalid + valid via multi-col? paste into sum: invalid number
  await page.locator('tbody tr').first().locator('td').nth(sumIdx).click()
  await page.locator('[role=grid]').focus()
  await page.evaluate(async () => {
    const grid = document.querySelector('[role=grid]')
    const dt = new DataTransfer()
    // one invalid in sum column area — paste single bad value
    dt.setData('text/plain', 'не число')
    grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForTimeout(800)
  // Also paste a mixed block: start at Клиент with two cols including bad sum — better UX shot
  // Find Клиент
  let clientIdx = -1
  for (let i = 0; i < await headers.count(); i++) {
    if ((await headers.nth(i).innerText()).includes('Клиент')) clientIdx = i
  }
  await page.locator('tbody tr').nth(1).locator('td').nth(clientIdx).click()
  await page.locator('[role=grid]').focus()
  // From client: client\tphone\tsum — need to match column order. Клиент, Телефон, Сумма...
  await page.evaluate(async () => {
    const grid = document.querySelector('[role=grid]')
    const dt = new DataTransfer()
    dt.setData('text/plain', 'ООО Тест\t+70001112233\tплохое\nООО Ок\t+70001112234\t1500')
    grid.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForTimeout(1200)
  const errCheck = await page.evaluate(() => {
    const banner = document.getElementById('spreadsheet-error')?.textContent || ''
    const invalid = document.querySelector('td[aria-invalid="true"]')
    const raw = invalid?.textContent?.trim() || ''
    const nums = [...document.querySelectorAll('button[title="Открыть запись"]')].slice(0, 6).map(b => getComputedStyle(b).color)
    return { banner, raw, nums }
  })
  console.log('paste-error check', errCheck)
  if (!/Строка \d+: в поле «Сумма» нужно число/.test(errCheck.banner)) throw new Error(`bad banner: ${errCheck.banner}`)
  if (!/плохое|не число/.test(errCheck.raw)) throw new Error(`expected invalid raw in cell, got: ${errCheck.raw}`)
  await shot(page, 'paste-error-cell')
  await ctx.close()
}

// --- delete-toast ---
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  await openGrid(page)
  // hover last visible data row's number cell to show trash, click delete
  const row = page.locator('tbody tr').filter({ has: page.locator('td[role=gridcell]') }).last()
  await row.hover()
  await page.waitForSelector('tbody tr[data-delete-armed] button[title="Удалить строку"]', { timeout: 3000 })
  await row.locator('button[title="Удалить строку"]').click()
  await page.waitForFunction(() => /Строка удалена/.test(document.body.innerText), null, { timeout: 8000 })
  await page.waitForTimeout(300)
  await shot(page, 'delete-toast')
  await ctx.close()
}

await browser.close()
console.log('ALL SHOTS DONE')
