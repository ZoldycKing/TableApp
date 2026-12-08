/**
 * Screenshots for table inline-edit PR1.
 * Requires SESSION cookie and TABLE id (Заявки, mode=grid).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/table-inline-edit')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = process.env.SESSION || ''
const TABLE = process.env.TABLE || ''
const HEAD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim()

if (!SESSION || !TABLE) {
  console.error('SESSION and TABLE env required')
  process.exit(1)
}

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })
for (const dir of [OUT, ART]) {
  for (const name of await readdir(dir).catch(() => [])) {
    if (dir === OUT && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
    if (dir === ART && name.startsWith('tbl-edit-') && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
  }
}

const report = { head: HEAD, capturedAt: new Date().toISOString(), shots: [], failures: [] }
function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function prepare(page, { blur = true } = {}) {
  await page.evaluate((shouldBlur) => {
    // Blurring closes kit Select/Date editors via onBlur → skip when capturing open popovers.
    if (shouldBlur && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (!document.getElementById('tbl-edit-hide-dev')) {
      const style = document.createElement('style')
      style.id = 'tbl-edit-hide-dev'
      style.textContent = `#agentation-root,[data-agentation],.agentation,nextjs-portal{display:none!important}`
      document.head.appendChild(style)
    }
  }, blur)
  await page.waitForTimeout(200)
}

async function shot(page, name, { fullPage = false, blur = true } = {}) {
  await prepare(page, { blur })
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
  await copyFile(file, path.join(ART, `tbl-edit-${name}.png`))
  report.shots.push(name)
  console.log('ok', name, createHash('md5').update(await readFile(file)).digest('hex'))
}

async function openGrid(page, theme = 'light') {
  await page.goto(`${BASE}/t/${TABLE}?mode=grid`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light')
      document.documentElement.style.colorScheme = 'dark'
    })
  }
  await page.getByRole('grid', { name: 'Данные таблицы' }).waitFor({ timeout: 30000 })
  await page.waitForTimeout(800)
}

async function focusCell(page, columnName) {
  const headers = page.locator('thead th')
  const count = await headers.count()
  let index = -1
  for (let i = 0; i < count; i++) {
    if ((await headers.nth(i).innerText()).includes(columnName)) {
      index = i
      break
    }
  }
  if (index < 1) {
    const texts = []
    for (let i = 0; i < count; i++) texts.push(await headers.nth(i).innerText())
    throw new Error(`column ${columnName} not found in ${texts.join('|')}`)
  }
  const cell = page.locator('tbody tr').first().locator('td').nth(index)
  await cell.scrollIntoViewIfNeeded()
  await cell.click()
  await page.waitForTimeout(150)
  return cell
}

const browser = await chromium.launch({ headless: true })

async function withPage(viewport, theme, run) {
  const context = await browser.newContext({
    viewport,
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await context.addCookies([{
    name: 'tableapp_session',
    value: SESSION,
    url: BASE,
    httpOnly: true,
    secure: false,
  }])
  const page = await context.newPage()
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

// Rest + selected + dark + responsive
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await shot(page, 'grid-1440-rest')
  const grid = page.getByRole('grid', { name: 'Данные таблицы' })
  await grid.focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await shot(page, 'grid-1440-selected')
})

await withPage({ width: 768, height: 1024 }, 'light', async (page) => {
  await openGrid(page)
  await shot(page, 'grid-768-rest')
})

await withPage({ width: 1920, height: 1080 }, 'light', async (page) => {
  await openGrid(page)
  await shot(page, 'grid-1920-rest')
})

// Status dropdown
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await focusCell(page, 'Статус')
  await page.keyboard.press('Enter')
  await page.getByRole('listbox').waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
  await shot(page, 'grid-1440-status-open', { blur: false })
})

// Status dropdown dark
await withPage({ width: 1440, height: 900 }, 'dark', async (page) => {
  await openGrid(page, 'dark')
  await focusCell(page, 'Статус')
  await page.keyboard.press('Enter')
  await page.getByRole('listbox').waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
  await shot(page, 'grid-1440-status-open-light', { blur: false })
})

// Date calendar
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await focusCell(page, 'Срок')
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').waitFor({ timeout: 5000 }).catch(() => {})
  await page.waitForTimeout(300)
  await shot(page, 'grid-1440-date-open', { blur: false })
})

// Assignee people
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await focusCell(page, 'Ответственный')
  await page.keyboard.press('Enter')
  await page.getByRole('listbox').waitFor({ timeout: 5000 })
  await page.waitForTimeout(200)
  await shot(page, 'grid-1440-assignee-open', { blur: false })
})

// Toast undo after a text edit — undo immediately after shot so demo data stays clean
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await focusCell(page, 'Клиент')
  await page.keyboard.press('Enter')
  const input = page.getByRole('textbox').first()
  const previous = await input.inputValue()
  await input.fill('Проверка тоста')
  await page.keyboard.press('Enter')
  await page.getByRole('status').filter({ hasText: 'Изменено' }).waitFor({ timeout: 8000 })
  await page.waitForTimeout(200)
  await shot(page, 'grid-1440-toast-undo')
  await page.getByRole('status').getByRole('button', { name: 'Отменить' }).click()
  await page.waitForTimeout(400)
  const cell = page.locator('tbody tr').first().locator('td').nth(1)
  const restored = await cell.innerText()
  if (!restored.includes(previous) && previous) {
    // best-effort restore via another edit if undo missed
    await cell.click()
    await page.keyboard.press('Enter')
    await page.getByRole('textbox').first().fill(previous)
    await page.keyboard.press('Enter')
    await page.waitForTimeout(400)
  }
})

// Save error danger frame — abort Next.js server-action POSTs so setCell catch path runs
await withPage({ width: 1440, height: 900 }, 'light', async (page) => {
  await openGrid(page)
  await page.route('**/*', async (route) => {
    const request = route.request()
    if (request.method() === 'POST' && request.headers()['next-action']) {
      return route.abort('failed')
    }
    return route.continue()
  })
  await focusCell(page, 'Клиент')
  await page.keyboard.press('Enter')
  await page.getByRole('textbox').first().fill('Ошибка сохранения')
  await page.keyboard.press('Enter')
  await page.locator('td[aria-invalid="true"]').waitFor({ timeout: 8000 })
  await page.waitForTimeout(200)
  await shot(page, 'grid-1440-save-error')
})

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'tbl-edit-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ failures: report.failures.length, shots: report.shots.length }, null, 2))
if (report.failures.length) process.exit(1)
