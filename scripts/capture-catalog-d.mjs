/**
 * Скриншоты каталога D после ревью #79: одна кнопка + ссылки, switch,
 * синий прогресс, тост снизу, компактные решённые строки.
 * Viewport: 390 / 768 / 1440 / 1920 + dark 1440, тост отмены, решённые.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/catalog-d')
const ART = '/opt/cursor/artifacts'
const MEANING = path.join(ROOT, 'packages/import/fixtures/meaning.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {} }

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(300)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  await copyFile(file, path.join(ART, `${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openMeaning(page) {
  await page.locator('input[type="file"]').setInputFiles(MEANING)
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
  await page.getByText(/Осталось \d+|Все проблемы решены/).first().waitFor({ timeout: 60_000 })
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark'
      for (const el of document.querySelectorAll('[data-scheme]')) el.setAttribute('data-scheme', 'dark')
    })
    await page.waitForTimeout(200)
  }
  await run(page)
  await context.close()
}

async function geometry(page) {
  return page.evaluate(() => {
    const root = document.documentElement
    const blocks = [...document.querySelectorAll('[class*="problemBlock"]')]
    const typeBlocks = blocks.filter((block) => block.textContent.includes('Оставить текстом'))
    const unequal = []
    const stackedTypeButtons = []
    for (const block of typeBlocks) {
      const actions = block.querySelector('[class*="formActions"]')
      const own = actions ? [...actions.querySelectorAll('button')] : []
      if (own.length !== 1) stackedTypeButtons.push({ text: block.textContent.slice(0, 40), count: own.length })
      if (own.length >= 2) {
        const widths = own.map((b) => Math.round(b.getBoundingClientRect().width))
        if (Math.max(...widths) - Math.min(...widths) > 1) unequal.push({ widths })
      }
    }
    const wrapped = []
    const covered = []
    const actionButtons = [...document.querySelectorAll('[class*="problemBlock"] [class*="formActions"] button')]
    for (const b of actionButtons) {
      const r = b.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const range = document.createRange()
      range.selectNodeContents(b)
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
      if (lines.size > 1) wrapped.push({ text: b.textContent, lines: lines.size })
      const x = r.left + r.width / 2
      const y = r.top + r.height / 2
      if (y < 0 || y > window.innerHeight || x < 0 || x > window.innerWidth) continue
      const hit = document.elementFromPoint(x, y)
      if (!hit || !(b === hit || b.contains(hit))) {
        covered.push({ text: b.textContent, by: String(hit?.className ?? hit?.tagName).slice(0, 80) })
      }
    }
    const panel = document.querySelector('[class*="problemPanel"]')
    const panelText = panel?.textContent ?? ''
    const counter = panelText.match(/Осталось (\d+) (проблем[аыь]?)(?![А-Яа-яЁё])/)
    let pluralOk = true
    if (counter) {
      const n = Number(counter[1])
      const word = counter[2]
      const ones = n % 10
      const tens = n % 100
      const expected = tens >= 11 && tens <= 14 ? 'проблем' : ones === 1 ? 'проблема' : ones >= 2 && ones <= 4 ? 'проблемы' : 'проблем'
      pluralOk = word === expected
    }
    const meter = panel?.querySelector('[class*="problemMeter"] span')
    const meterColor = meter ? getComputedStyle(meter).backgroundColor : ''
    const switchEl = panel?.querySelector('[role="switch"]')
    const toast = document.querySelector('[class*="toastHost"]')
    const toastBox = toast?.querySelector('[class*="toast"]')
    let toastAlign = null
    let toastBottom = null
    if (toastBox) {
      const style = getComputedStyle(toastBox)
      toastAlign = style.alignItems
      const host = toast.getBoundingClientRect()
      toastBottom = Math.round(window.innerHeight - host.bottom)
    }
    const doneRows = [...document.querySelectorAll('[class*="problemDoneRow"]')]
    const isoDates = (panelText.match(/\d{4}-\d{2}-\d{2}/g) ?? []).length
    const typeLinksMissing = typeBlocks.filter((block) => !block.textContent.includes('Показать в таблице')).length
    return {
      overflowX: root.scrollWidth - root.clientWidth,
      problemBlocks: blocks.length,
      typeBlocks: typeBlocks.length,
      stackedTypeButtons,
      unequalButtons: unequal,
      wrappedButtons: wrapped,
      coveredButtons: covered,
      nativeControls: document.querySelectorAll('select, input[type="checkbox"], input[type="radio"], input[type="date"]').length,
      counter: counter ? counter[0] : null,
      pluralOk,
      isoDatesInPanel: isoDates,
      hasSwitch: Boolean(switchEl),
      switchChecked: switchEl?.getAttribute('aria-checked') ?? null,
      meterColor,
      toastAlign,
      toastBottom,
      doneRows: doneRows.length,
      typeLinksMissing,
      pendingNote: /требуют вашего решения|требует вашего решения/.test(panelText),
    }
  })
}

function isBlueOrGreen(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  if (!m) return false
  const r = Number(m[1])
  const g = Number(m[2])
  const b = Number(m[3])
  // Accent blue or success green — not the warm warning brown.
  return b > r + 20 || g > r + 20
}

function verdict(name, geo, extra = {}) {
  const problems = []
  if (geo.overflowX > 0) problems.push(`horizontal overflow ${geo.overflowX}px`)
  if (geo.stackedTypeButtons?.length) problems.push(`type blocks with ≠1 action: ${JSON.stringify(geo.stackedTypeButtons)}`)
  if (geo.unequalButtons.length) problems.push(`unequal buttons: ${JSON.stringify(geo.unequalButtons)}`)
  if (geo.wrappedButtons.length) problems.push(`wrapped buttons: ${JSON.stringify(geo.wrappedButtons)}`)
  if (geo.coveredButtons.length) problems.push(`covered buttons: ${JSON.stringify(geo.coveredButtons)}`)
  if (geo.nativeControls > 0) problems.push(`native controls: ${geo.nativeControls}`)
  if (!geo.pluralOk) problems.push(`plural mismatch: ${geo.counter}`)
  if (geo.isoDatesInPanel > 0) problems.push('ISO date in panel text')
  if (geo.typeLinksMissing > 0) problems.push(`type blocks without jump link: ${geo.typeLinksMissing}`)
  if (geo.hasSwitch === false) problems.push('missing filter switch')
  if (geo.meterColor && !isBlueOrGreen(geo.meterColor)) problems.push(`meter not accent/success: ${geo.meterColor}`)
  if (extra.requireToast) {
    if (!geo.toastAlign) problems.push('toast missing')
    else {
      if (geo.toastAlign !== 'center') problems.push(`toast align-items=${geo.toastAlign}`)
      if (geo.toastBottom != null && geo.toastBottom < 8) problems.push(`toast too low: ${geo.toastBottom}px from bottom`)
    }
  }
  if (extra.requireDoneRows && geo.doneRows < 1) problems.push('no compact done rows')
  if (extra.requirePendingNote && !geo.pendingNote) problems.push('missing pending-types note in summary')
  report.checks[name] = { ...geo, ok: problems.length === 0, problems }
  console.log(name, problems.length === 0 ? 'OK' : problems)
}

const browser = await chromium.launch({ headless: true })
try {
  for (const width of [390, 768, 1440, 1920]) {
    await withPage(browser, { width, height: width < 800 ? 844 : 1000 }, 'light', async (page) => {
      await openMeaning(page)
      await page.evaluate(() => window.scrollTo(0, 0))
      verdict(`light-${width}`, await geometry(page))
      await shot(page, `catalog-d-${width}`)
    })
  }

  await withPage(browser, { width: 1440, height: 1000 }, 'dark', async (page) => {
    await openMeaning(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    verdict('dark-1440', await geometry(page))
    await shot(page, 'catalog-d-dark-1440')
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Исправить автоматически' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(500)
    // Тост снизу + решённые компактные строки в одном кадре.
    await page.locator('[class*="problemDoneRow"]').first().scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForTimeout(200)
    await shot(page, 'catalog-d-undo-toast-1440')
    await shot(page, 'catalog-d-resolved-1440')
    verdict('undo-toast-1440', await geometry(page), { requireToast: true, requireDoneRows: true, requirePendingNote: true })
    await page.getByRole('button', { name: 'Отменить' }).click()
    await page.getByText(/Осталось \d+/).first().waitFor({ timeout: 15_000 })
    report.checks.undoRestored = { ok: true }
  })

  await withPage(browser, { width: 390, height: 844 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Исправить автоматически' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await shot(page, 'catalog-d-undo-toast-390')
    verdict('undo-toast-390', await geometry(page), { requireToast: true })
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Сделать числами' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await page.locator('[class*="problemDoneRow"]').first().scrollIntoViewIfNeeded().catch(() => {})
    await shot(page, 'catalog-d-type-accept-1440')
    verdict('type-accept-1440', await geometry(page), { requireDoneRows: true })
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    const toggle = page.getByRole('switch', { name: /Только строки с проблемами/ })
    await toggle.click()
    await page.waitForTimeout(300)
    report.checks.filterPressed = (await toggle.getAttribute('aria-checked')) === 'true'
    await shot(page, 'catalog-d-filter-1440')
    verdict('filter-1440', await geometry(page))
  })
} finally {
  await browser.close()
}

const failed = Object.entries(report.checks).filter(([, value]) => value.ok === false)
report.ok = failed.length === 0
await writeFile(path.join(OUT, 'selfcheck.json'), JSON.stringify(report, null, 2))
console.log(report.ok ? 'self-check OK' : `self-check FAILED: ${failed.map(([name]) => name).join(', ')}`)
console.log('done →', OUT)
