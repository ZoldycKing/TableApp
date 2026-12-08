/**
 * Скрины и self-check для /t/[tableId] + /tables/[tableId] (аудит T-23).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/table-sheet-kit')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/workspace.txt', 'utf8')).trim()
const TABLE_ID = process.env.TABLE_ID || 'tbl_mko6a3wyaht52fmb'

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], tableId: TABLE_ID }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name, { fullPage = false } = {}) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(200)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
  await copyFile(file, path.join(ART, `table-sheet-${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  if (theme === 'dark') {
    await page.addInitScript(() => document.documentElement.setAttribute('data-theme', 'light'))
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

async function measure(page, pathName) {
  return page.evaluate((route) => {
    const visible = (el) => el instanceof HTMLElement && el.offsetParent !== null
    const parseColor = (value) => {
      const m = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/i)
      if (!m) return null
      return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] }
    }
    const luminance = ({ r, g, b }) => {
      const channel = (c) => {
        const s = c / 255
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }
    const contrast = (fg, bg) => {
      const L1 = luminance(fg)
      const L2 = luminance(bg)
      const lighter = Math.max(L1, L2)
      const darker = Math.min(L1, L2)
      return (lighter + 0.05) / (darker + 0.05)
    }
    const solidBg = (el) => {
      let node = el
      while (node && node !== document.documentElement) {
        const color = parseColor(getComputedStyle(node).backgroundColor)
        if (color && color.a > 0.95) return color
        node = node.parentElement
      }
      return parseColor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 }
    }

    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"], input[type="time"], input[type="checkbox"]')]
      .filter(visible)
      .map(el => ({ tag: el.tagName, type: el.getAttribute('type') }))
    const dialog = document.querySelector('[role="dialog"]')
    const primaryRoot = dialog && visible(dialog) ? dialog : document
    const primaries = [...primaryRoot.querySelectorAll('[data-variant="primary"]')]
      .filter(visible)
      .map(el => el.textContent?.trim() || '')
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        if (!visible(btn)) return false
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const platform = [...document.querySelectorAll('[class*="platform-primary"], [class*="platform-secondary"]')]
      .filter(visible).length
    const nativeDialogs = [...document.querySelectorAll('dialog')].filter(el => el.open).length
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const badDates = [...document.body.innerText.matchAll(/\b\d{1,2}\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)/gi)].length
    const isoDates = [...document.body.innerText.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].length

    const cell = document.querySelector('[data-grid-cell]:not([data-editing="true"])')
    let cellContrast = null
    if (cell && visible(cell)) {
      const fg = parseColor(getComputedStyle(cell).color)
      const bg = solidBg(cell)
      if (fg && bg) cellContrast = Math.round(contrast(fg, bg) * 100) / 100
    }

    const backLink = [...document.querySelectorAll('a')].some(el => visible(el) && /^←\s*Все таблицы/.test(el.textContent || ''))
    const crumbTables = [...document.querySelectorAll('a')].some(el => visible(el) && el.textContent?.trim() === 'Таблицы' && el.getAttribute('href') === '/tables')
    const underlinedHelp = [...document.querySelectorAll('button, a')]
      .filter(el => visible(el) && /Как работать с таблицей/.test(el.textContent || ''))
      .some(el => getComputedStyle(el).textDecorationLine.includes('underline'))

    return {
      path: route,
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      natives: natives.length,
      nativeDetails: natives,
      primaries,
      primaryCount: primaries.length,
      wraps,
      platform,
      nativeDialogs,
      dates: dates.slice(0, 8),
      badDates,
      isoDates,
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      dialogOpen: Boolean(dialog && visible(dialog)),
      editing: Boolean(document.querySelector('[data-editing="true"]')),
      cellContrast,
      backLink,
      crumbTables,
      underlinedHelp,
    }
  }, pathName)
}

function assertClean(key, metrics, { allowPrimary = 1, requireCell = false, requireCrumb = false } = {}) {
  report.checks[key] = metrics
  if (metrics.natives) fail(`${key}-native`, `natives=${metrics.natives} ${JSON.stringify(metrics.nativeDetails)}`)
  if (metrics.nativeDialogs) fail(`${key}-dialog`, `open native <dialog>: ${metrics.nativeDialogs}`)
  if (metrics.platform) fail(`${key}-platform`, `platform-* classes visible: ${metrics.platform}`)
  if (metrics.primaryCount > allowPrimary) fail(`${key}-primary`, `primaries=${metrics.primaryCount} (${metrics.primaries.join(' | ')})`)
  if (metrics.wraps.length) fail(`${key}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
  if (metrics.badDates || metrics.isoDates) fail(`${key}-dates`, `bad/iso dates bad=${metrics.badDates} iso=${metrics.isoDates}`)
  if ((requireCell || metrics.cellContrast != null) && metrics.cellContrast != null && metrics.cellContrast < 4.5) {
    fail(`${key}-contrast`, `cell contrast ${metrics.cellContrast} < 4.5`)
  }
  if (requireCell && metrics.cellContrast == null) fail(`${key}-contrast`, 'no measurable grid cell')
  if (metrics.backLink) fail(`${key}-back`, 'legacy «← Все таблицы» still visible')
  if (requireCrumb && !metrics.crumbTables) fail(`${key}-crumb`, 'missing breadcrumb Таблицы')
  if (metrics.underlinedHelp) fail(`${key}-help`, 'help link is underlined at rest')
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Заявки' }).waitFor()
    const metrics = await measure(page, `/t/${TABLE_ID}?mode=grid`)
    assertClean(`grid-${viewport.name}`, metrics, { requireCell: true, requireCrumb: true })
    await shot(page, `grid-${viewport.name}`)
  })

  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/t/${TABLE_ID}?mode=records`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Заявки' }).waitFor()
    assertClean(`records-${viewport.name}`, await measure(page, `/t/${TABLE_ID}?mode=records`), { requireCrumb: true })
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `records-${viewport.name}`)
  })

  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/tables/${TABLE_ID}`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Заявки' }).waitFor()
    assertClean(`overview-${viewport.name}`, await measure(page, `/tables/${TABLE_ID}`), { requireCrumb: true })
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `overview-${viewport.name}`)
  })
}

for (const name of ['390', '1440']) {
  const viewport = VIEWPORTS.find(v => v.name === name)
  await withPage(browser, viewport, 'dark', async (page) => {
    await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
    await page.waitForTimeout(200)
    assertClean(`grid-dark-${name}`, await measure(page, `grid-dark-${name}`), { requireCell: true, requireCrumb: true })
    await shot(page, `grid-dark-${name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/tables/${TABLE_ID}`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  assertClean('overview-dark-1440', await measure(page, 'overview-light'), { requireCrumb: true })
  await shot(page, 'overview-dark-1440')
})

// Filter with a condition
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.getByRole('button', { name: /^Фильтр/ }).first().click()
  await page.getByRole('dialog', { name: 'Фильтр' }).waitFor()
  await page.getByRole('button', { name: 'Условие', exact: true }).click()
  await page.waitForTimeout(200)
  assertClean('filter-condition-1440', await measure(page, 'filter'), { allowPrimary: 1 })
  await shot(page, 'filter-condition-1440')
})

// Fields modal
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.getByRole('button', { name: 'Поля' }).first().click()
  await page.getByRole('dialog', { name: 'Поля таблицы' }).waitFor()
  assertClean('fields-modal-1440', await measure(page, 'fields'), { allowPrimary: 1 })
  await shot(page, 'fields-modal-1440')
})

// Help modal + dark modal
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Как работать с таблицей' }).click()
  await page.getByRole('dialog', { name: 'Работа с таблицей' }).waitFor()
  assertClean('help-modal-1440', await measure(page, 'help'), { allowPrimary: 1 })
  await shot(page, 'help-modal-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.getByRole('button', { name: 'Как работать с таблицей' }).click()
  await page.getByRole('dialog', { name: 'Работа с таблицей' }).waitFor()
  assertClean('help-modal-dark-1440', await measure(page, 'help-light'), { allowPrimary: 1, requireCell: true })
  await shot(page, 'help-modal-dark-1440')
})

// Cell edit (text + date)
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await page.locator('[data-grid-cell]').first().dblclick()
  await page.waitForSelector('[data-editing="true"]')
  assertClean('cell-edit-text-1440', await measure(page, 'cell-text'))
  await shot(page, 'cell-edit-text-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  const idx = await page.evaluate(() =>
    [...document.querySelectorAll('thead th[role="columnheader"]')].findIndex(el => el.textContent?.includes('Срок')),
  )
  const row = page.locator('tbody tr[role="row"]').filter({ has: page.locator('[data-grid-cell]') }).first()
  await row.locator('[data-grid-cell]').nth(idx - 1).dblclick()
  await page.waitForSelector('[data-editing="true"]')
  assertClean('cell-edit-date-1440', await measure(page, 'cell-date'))
  await shot(page, 'cell-edit-date-1440')
})

// Field editor
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/t/${TABLE_ID}?mode=grid`, { waitUntil: 'networkidle' })
  await page.getByRole('button', { name: 'Поля' }).first().click()
  await page.getByRole('button', { name: /Настроить поле «Срок»/ }).click()
  await page.getByRole('dialog', { name: 'Настройки поля' }).waitFor()
  await page.waitForTimeout(200)
  assertClean('field-editor-1440', await measure(page, 'field-editor'), { allowPrimary: 1 })
  await shot(page, 'field-editor-1440')
})

await browser.close()

const reportPath = path.join(OUT, 'report.json')
await writeFile(reportPath, JSON.stringify(report, null, 2))
await copyFile(reportPath, path.join(ART, 'table-sheet-kit-report.json'))

if (report.failures.length) {
  console.error(`\n${report.failures.length} failure(s)`)
  process.exit(1)
}
console.log(`\nOK ${report.shots.length} shots, natives=0`)
