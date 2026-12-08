/**
 * PR3b screenshots: View popover + mobile cards.
 * Env: SESSION, TABLE, BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) { console.error('SESSION required'); process.exit(1) }

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-view-mobile-cards'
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
    const toast = root.querySelector('[data-nextjs-toast], [data-next-badge]')
    if (!toast) return true
    const r = toast.getBoundingClientRect()
    if (r.width > 2 && r.height > 2 && /Issue/i.test(toast.textContent || '')) return false
    return true
  })
}

async function calm(page) {
  await page.waitForFunction(() => {
    const body = document.body?.innerText || ''
    if (/сохранение/.test(body)) return false
    const btn = [...document.querySelectorAll('button')].find(el => /^Новая запись$/.test(el.textContent || ''))
    if (btn && btn.disabled) return false
    return true
  }, { timeout: 8000 }).catch(() => {})
  await page.waitForTimeout(150)
}

async function shot(page, name) {
  await calm(page)
  const ok = await noIssue(page)
  if (!ok) throw new Error(`Next overlay before ${name}`)
  const file = `${OUT}/tbl-pr3b-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  console.log('shot', name, 'ok')
}

async function openGrid(page) {
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(600)
}

/** Clear grouping left by earlier shots so the View badge stays off for defaults. */
async function clearViewExtras(page) {
  const view = page.getByRole('button', { name: /Вид/ })
  const label = await view.getAttribute('aria-label')
  if (label !== 'Вид: есть изменения') return
  await openView(page)
  const dialog = page.locator('[role=dialog]').filter({ has: page.locator('h2', { hasText: 'Вид' }) })
  const group = dialog.getByRole('button', { name: 'Группировать по' })
  const text = await group.innerText()
  if (!/Без группировки/.test(text)) {
    await group.click()
    await page.getByRole('option', { name: 'Без группировки' }).click()
    await page.waitForTimeout(300)
  }
  const regular = dialog.getByRole('radio', { name: 'Обычно' })
  if (await regular.count() && (await regular.getAttribute('aria-checked')) === 'true') {
    await dialog.getByRole('radio', { name: 'Компактно' }).click()
    await page.waitForTimeout(200)
  }
  await page.keyboard.press('Escape')
  await page.waitForTimeout(300)
}

async function openView(page) {
  const title = page.locator('h2', { hasText: 'Вид' })
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await page.getByRole('button', { name: /Вид/ }).click()
    try {
      await title.waitFor({ state: 'visible', timeout: 4000 })
      await page.waitForTimeout(150)
      return
    } catch {
      await page.keyboard.press('Escape').catch(() => {})
      await page.waitForTimeout(250)
    }
  }
  await title.waitFor({ state: 'visible', timeout: 5000 })
}

const browser = await chromium.launch({ headless: true })
const session = SESSION

async function withPage(viewport, theme, run) {
  const ctx = await browser.newContext({
    viewport,
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await ctx.addCookies([{ name: 'tableapp_session', value: session, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  try {
    await run(page)
  } finally {
    await ctx.close()
  }
}

// view-popover-1440
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await clearViewExtras(page)
  await openView(page)
  await shot(page, 'view-popover-1440')
})

// view-popover-1440 dark
await withPage({ width: 1440, height: 900 }, 'dark', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await enableDark(page)
  await openView(page)
  await shot(page, 'view-popover-1440-light')
})

// view-grouped-1440
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await openView(page)
  const dialog = page.locator('[role=dialog]').filter({ has: page.locator('h2', { hasText: 'Вид' }) })
  await dialog.getByRole('button', { name: 'Группировать по' }).click()
  await page.getByRole('option', { name: 'Статус' }).click()
  await page.waitForTimeout(400)
  await dialog.getByRole('button', { name: 'Группировать по' }).filter({ hasText: 'Статус' }).waitFor({ timeout: 5000 })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(500)
  await page.getByRole('button', { name: /Вид: есть изменения/ }).waitFor({ timeout: 5000 })
  await shot(page, 'view-grouped-1440')
})

// table-768
await withPage({ width: 768, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await shot(page, 'table-768')
})

// mobile-cards-390
await withPage({ width: 390, height: 844 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('list', { name: 'Записи карточками' }).waitFor({ timeout: 30000 })
  await clearViewExtras(page)
  const badge = await page.getByRole('button', { name: /Вид/ }).getAttribute('aria-label')
  if (badge !== 'Вид') throw new Error(`expected default View badge off, got ${badge}`)
  await shot(page, 'mobile-cards-390')
})

// mobile-cards-360
await withPage({ width: 360, height: 800 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('list', { name: 'Записи карточками' }).waitFor({ timeout: 30000 })
  await clearViewExtras(page)
  await shot(page, 'mobile-cards-360')
})

// mobile-cards-390 dark
await withPage({ width: 390, height: 844 }, 'dark', async (page) => {
  await openGrid(page)
  await enableDark(page)
  await page.getByRole('list', { name: 'Записи карточками' }).waitFor({ timeout: 30000 })
  await clearViewExtras(page)
  await shot(page, 'mobile-cards-390-light')
})

// mobile-cards-selected-390 — scroll to end so last card clears the bulk bar
await withPage({ width: 390, height: 844 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('list', { name: 'Записи карточками' }).waitFor({ timeout: 30000 })
  await clearViewExtras(page)
  await page.getByRole('checkbox', { name: 'Выбрать строку 1' }).click()
  await page.getByRole('checkbox', { name: 'Выбрать строку 2' }).click()
  await page.getByLabel('Массовые действия').waitFor({ timeout: 5000 })
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.waitForTimeout(250)
  await shot(page, 'mobile-cards-selected-390')
})

// view-popover-390
await withPage({ width: 390, height: 844 }, 'light', async (page) => {
  await openGrid(page)
  await page.getByRole('list', { name: 'Записи карточками' }).waitFor({ timeout: 30000 })
  await openView(page)
  await page.locator('[role=dialog]').getByText('Карточки').waitFor({ timeout: 3000 })
  await shot(page, 'view-popover-390')
})

console.log('self-check done')
await browser.close()
