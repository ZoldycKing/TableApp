/**
 * PR4 screenshots: keyboard, ranges, fill handle, shortcuts.
 * Env: SESSION, TABLE, BASE.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir } from 'node:fs/promises'

const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || 'tbl_mko6a3wyaht52fmb'
const BASE = process.env.BASE || 'http://127.0.0.1:3917'
if (!SESSION) { console.error('SESSION required'); process.exit(1) }

const OUT = '/opt/cursor/artifacts'
const ART = 'artifacts/table-keyboard-ranges'
await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function enableDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark')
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

async function shot(page, name) {
  const ok = await noIssue(page)
  if (!ok) throw new Error(`Next overlay before ${name}`)
  const file = `${OUT}/tbl-pr4-${name}.png`
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, `${ART}/${name}.png`)
  console.log('shot', name, 'ok')
}

async function openGrid(page) {
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'networkidle', timeout: 90000 })
  await page.getByRole('grid').waitFor({ timeout: 30000 })
  await page.waitForTimeout(600)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  await page.locator('[data-grid-cell]').first().click()
  await page.waitForTimeout(120)
}

async function ctrlD(page) {
  await page.evaluate(() => {
    const grid = document.querySelector('[role=grid]')
    if (grid instanceof HTMLElement) grid.focus()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, bubbles: true, cancelable: true }))
  })
}

const browser = await chromium.launch({ headless: true })

async function withPage(theme, run) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await ctx.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE, httpOnly: true }])
  const page = await ctx.newPage()
  try {
    await run(page)
  } finally {
    await ctx.close()
  }
}

// active-cell
await withPage('light', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').focus()
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(150)
  await shot(page, 'active-cell')
})

// editing-cell
await withPage('light', async (page) => {
  await openGrid(page)
  await page.getByRole('grid').focus()
  await page.keyboard.press('Enter')
  await page.waitForTimeout(200)
  await shot(page, 'editing-cell')
})

// range-selected-sum
await withPage('light', async (page) => {
  await openGrid(page)
  const grid = page.getByRole('grid')
  await grid.focus()
  // Move to currency column (Сумма) — typically 3rd data col after Клиент, Телефон
  for (let i = 0; i < 8; i++) {
    const label = await grid.getAttribute('aria-activedescendant')
    if (label && /amount|sum|сумм/i.test(label)) break
    // Prefer locating by header then click first data cell in that column
    await page.keyboard.press('ArrowRight')
  }
  // Find Сумма column via header and click first body cell under it
  const amountHeader = page.getByRole('columnheader', { name: /Сумма/ })
  if (await amountHeader.count()) {
    const box = await amountHeader.boundingBox()
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height + 24)
      await page.waitForTimeout(100)
      await grid.focus()
    }
  }
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.waitForTimeout(200)
  await page.getByText(/Выделено/).waitFor({ timeout: 3000 }).catch(() => {})
  await shot(page, 'range-selected-sum')
})

// range-selected-sum dark
await withPage('dark', async (page) => {
  await openGrid(page)
  await enableDark(page)
  const amountHeader = page.getByRole('columnheader', { name: /Сумма/ })
  if (await amountHeader.count()) {
    const box = await amountHeader.boundingBox()
    if (box) {
      await page.mouse.click(box.x + box.width / 2, box.y + box.height + 24)
      await page.waitForTimeout(100)
      await page.getByRole('grid').focus()
    }
  }
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.waitForTimeout(200)
  await shot(page, 'range-selected-sum-dark')
})

// fill-handle-drag
await withPage('light', async (page) => {
  await openGrid(page)
  const grid = page.getByRole('grid')
  await grid.focus()
  const handle = page.locator('[class*="fillHandle"]').first()
  await handle.waitFor({ timeout: 5000 })
  const box = await handle.boundingBox()
  if (!box) throw new Error('no fill handle')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 120, { steps: 12 })
  await page.waitForTimeout(200)
  await shot(page, 'fill-handle-drag')
  await page.mouse.up()
  await page.waitForTimeout(400)
})

// fill-toast-undo
await withPage('light', async (page) => {
  await openGrid(page)
  const grid = page.getByRole('grid')
  await grid.focus()
  // Prefer a column with differing values (phone), so fill is not a no-op.
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowDown')
  await page.waitForTimeout(150)
  await page.keyboard.press('Control+d')
  try {
    await page.getByText(/Заполнено/).waitFor({ timeout: 6000 })
  } catch {
    const handle = page.locator('[class*="fillHandle"]').first()
    const box = await handle.boundingBox()
    if (box) {
      await page.mouse.move(box.x + 2, box.y + 2)
      await page.mouse.down()
      await page.mouse.move(box.x + 2, box.y + 110, { steps: 10 })
      await page.mouse.up()
      await page.getByText(/Заполнено/).waitFor({ timeout: 6000 })
    }
  }
  await page.waitForTimeout(200)
  await shot(page, 'fill-toast-undo')
})

// paste-range
await withPage('light', async (page) => {
  await openGrid(page)
  const grid = page.getByRole('grid')
  await grid.focus()
  await page.keyboard.press('ArrowDown')
  await page.waitForTimeout(100)
  await grid.evaluate((el) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', 'Вставка PR4')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForTimeout(700)
  await shot(page, 'paste-range')
})

// shortcuts-modal
await withPage('light', async (page) => {
  await openGrid(page)
  await page.keyboard.press('Shift+/')
  await page.getByRole('heading', { name: 'Горячие клавиши' }).waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'shortcuts-modal')
})

// shortcuts-modal dark
await withPage('dark', async (page) => {
  await openGrid(page)
  await enableDark(page)
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  // Close any side panel that may have opened from prior edits.
  const dialog = page.locator('.fixed.inset-0.z-50')
  if (await dialog.count()) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
  }
  await page.keyboard.press('Shift+/')
  await page.getByRole('heading', { name: 'Горячие клавиши' }).waitFor({ timeout: 5000 })
  await page.waitForTimeout(150)
  await shot(page, 'shortcuts-modal-dark')
})

console.log('self-check done')
await browser.close()
