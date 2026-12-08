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

async function dismissChrome(page) {
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(120)
  }
  // Close any leftover side panel / modal.
  await page.evaluate(() => {
    document.querySelectorAll('.fixed.inset-0.z-50 button[aria-label="Закрыть"]').forEach(btn => {
      if (btn instanceof HTMLElement) btn.click()
    })
  }).catch(() => {})
  await page.waitForTimeout(150)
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
  await page.waitForTimeout(500)
  await dismissChrome(page)
  // Click the cell chrome (not the title button) so the record panel stays closed.
  await page.locator('[data-grid-cell]').first().click({ position: { x: 4, y: 4 } })
  await page.getByRole('grid').focus()
  await page.waitForTimeout(120)
  const clients = await page.locator('[data-grid-cell]').evaluateAll(els =>
    els.filter(el => /ООО|ИП|ЗАО|АО/.test(el.textContent || '')).slice(0, 3).map(el => el.textContent?.trim()),
  )
  if (!clients.length) throw new Error('demo client names missing — restore seed data before capture')
}

async function focusField(page, fieldHint) {
  // Walk with arrows from the first data cell until aria-activedescendant matches field id/name hint.
  await page.locator('[data-grid-cell]').first().click({ position: { x: 8, y: 8 } })
  await page.getByRole('grid').focus()
  for (let i = 0; i < 12; i++) {
    const id = await page.getByRole('grid').getAttribute('aria-activedescendant')
    if (id && new RegExp(fieldHint, 'i').test(id)) return id
    await page.keyboard.press('ArrowRight')
  }
  throw new Error(`field not found: ${fieldHint}`)
}

async function goToRow(page, rowIndex) {
  await page.keyboard.press('Control+ArrowUp')
  for (let i = 0; i < rowIndex; i++) await page.keyboard.press('ArrowDown')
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

// Field id fragments from demo «Заявки» table.
const F_PHONE = 'fld_52nnfzv2cfmkp5m1'
const F_AMOUNT = 'fld_xsebzkq4yubt75r3'
const F_STATUS = 'fld_enmd4kt7hlctcomq'
const F_CLIENT = 'fld_fnv82aa8zriwokz0'

// active-cell
await withPage('light', async (page) => {
  await openGrid(page)
  await focusField(page, F_PHONE)
  await page.waitForTimeout(150)
  await shot(page, 'active-cell')
})

// editing-cell
await withPage('light', async (page) => {
  await openGrid(page)
  await focusField(page, F_CLIENT)
  await page.keyboard.press('F2')
  await page.locator('td[data-editing="true"] input, td[data-editing="true"] textarea').first().waitFor({ timeout: 4000 })
  await page.waitForTimeout(120)
  await shot(page, 'editing-cell')
  await page.keyboard.press('Escape')
})

// range-selected-sum
await withPage('light', async (page) => {
  await openGrid(page)
  await focusField(page, F_AMOUNT)
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.waitForTimeout(200)
  await page.getByText(/Сумма:/).waitFor({ timeout: 3000 })
  await page.getByText(/Среднее:/).waitFor({ timeout: 2000 })
  await shot(page, 'range-selected-sum')
})

// range-selected-sum dark
await withPage('dark', async (page) => {
  await openGrid(page)
  await enableDark(page)
  await focusField(page, F_AMOUNT)
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await page.waitForTimeout(200)
  await page.getByText(/Сумма:/).waitFor({ timeout: 3000 })
  await shot(page, 'range-selected-sum-light')
})

// fill-handle-drag — pull status «В работе» down 3 rows with dashed preview
await withPage('light', async (page) => {
  await openGrid(page)
  await dismissChrome(page)
  await focusField(page, F_STATUS)
  await goToRow(page, 1) // second row — «В работе»
  await page.waitForTimeout(150)
  const handle = page.locator('[class*="fillHandle"]').first()
  await handle.waitFor({ timeout: 5000 })
  const box = await handle.boundingBox()
  if (!box) throw new Error('no fill handle')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 36 * 3 + 10, { steps: 18 })
  await page.waitForTimeout(280)
  // Must show fill preview cells (dashed), no side panel.
  if (await page.locator('.fixed.inset-0.z-50').count()) throw new Error('record panel open during fill drag')
  await shot(page, 'fill-handle-drag')
  await page.mouse.up()
  await page.waitForTimeout(500)
  const undo = page.getByRole('button', { name: 'Отменить' })
  if (await undo.count()) await undo.click()
  await page.waitForTimeout(300)
})

// fill-toast-undo — fill status down (phones are identical → Ctrl+D no-ops)
await withPage('light', async (page) => {
  await openGrid(page)
  await dismissChrome(page)
  await focusField(page, F_STATUS)
  await goToRow(page, 1) // «В работе»
  const handle = page.locator('[class*="fillHandle"]').first()
  await handle.waitFor({ timeout: 5000 })
  const box = await handle.boundingBox()
  if (!box) throw new Error('no fill handle for toast')
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2, box.y + 36 * 3 + 10, { steps: 12 })
  await page.mouse.up()
  await page.getByText(/Заполнено/).waitFor({ timeout: 8000 })
  await page.waitForTimeout(200)
  await shot(page, 'fill-toast-undo')
  const undo = page.getByRole('button', { name: 'Отменить' })
  if (await undo.count()) await undo.click()
  await page.waitForTimeout(250)
})

// paste-range — paste into phone column then undo to keep clients clean
await withPage('light', async (page) => {
  await openGrid(page)
  await focusField(page, F_PHONE)
  await page.keyboard.press('ArrowDown')
  await page.getByRole('grid').evaluate((el) => {
    const dt = new DataTransfer()
    dt.setData('text/plain', '+7 900 111-22-33')
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
  })
  await page.waitForTimeout(700)
  await shot(page, 'paste-range')
  const undo = page.getByRole('button', { name: 'Отменить' })
  if (await undo.count()) await undo.click()
})

async function openShortcuts(page) {
  await dismissChrome(page)
  // Ensure no record panel / dialog is open before «?».
  if (await page.locator('.fixed.inset-0.z-50, [role="dialog"][aria-modal="true"]').count()) {
    await dismissChrome(page)
  }
  await page.getByRole('grid').focus()
  await page.keyboard.press('Shift+/')
  await page.getByRole('heading', { name: 'Горячие клавиши' }).waitFor({ timeout: 5000 })
  // Last shortcut must be fully visible (no modal-body scroll clip).
  const last = page.getByText('Диапазон строк по чекбоксам')
  await last.waitFor({ state: 'visible', timeout: 3000 })
  const clipped = await last.evaluate((el) => {
    const body = el.closest('[class*="modalBody"], [class*="modal"]') || el.parentElement
    if (!body) return true
    const er = el.getBoundingClientRect()
    const br = body.getBoundingClientRect()
    return er.bottom > br.bottom + 1 || er.top < br.top - 1
  })
  if (clipped) throw new Error('shortcuts modal clips last row')
  if (await page.locator('.fixed.inset-0.z-50').count()) {
    throw new Error('record panel open under shortcuts modal')
  }
}

// shortcuts-modal
await withPage('light', async (page) => {
  await openGrid(page)
  await openShortcuts(page)
  await page.waitForTimeout(120)
  await shot(page, 'shortcuts-modal')
})

// shortcuts-modal dark
await withPage('dark', async (page) => {
  await openGrid(page)
  await enableDark(page)
  await openShortcuts(page)
  await page.waitForTimeout(120)
  await shot(page, 'shortcuts-modal-light')
})

console.log('self-check done')
await browser.close()
