/**
 * Скриншоты каталога D: панель проблем, предложения типов, отмена.
 * Viewport: 390 / 768 / 1440 / 1920 + dark 1440, тост отмены, фильтр строк.
 * После съёмки — геометрический self-check: ширина кнопок, перенос текста,
 * перекрытие (elementFromPoint), горизонтальный скролл, нативные контролы,
 * склонение «Осталось N …». Результат: artifacts/catalog-d/selfcheck.json.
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

/** Геометрия панели проблем и её кнопок в текущем viewport. */
async function geometry(page) {
  return page.evaluate(() => {
    const root = document.documentElement
    const blocks = [...document.querySelectorAll('[class*="problemBlock"]')]
    const buttons = [...document.querySelectorAll('[class*="problemPanel"] button, [class*="problemBlock"] button')]
    const unequal = []
    for (const block of blocks) {
      const own = [...block.querySelectorAll('button')]
      if (own.length < 2) continue
      const widths = own.map((b) => Math.round(b.getBoundingClientRect().width))
      if (Math.max(...widths) - Math.min(...widths) > 1) unequal.push({ text: block.textContent.slice(0, 50), widths })
    }
    const wrapped = []
    const covered = []
    for (const b of buttons) {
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
    const isoDates = (panelText.match(/\d{4}-\d{2}-\d{2}/g) ?? []).length
    return {
      overflowX: root.scrollWidth - root.clientWidth,
      problemBlocks: blocks.length,
      unequalButtons: unequal,
      wrappedButtons: wrapped,
      coveredButtons: covered,
      nativeControls: document.querySelectorAll('select, input[type="checkbox"], input[type="radio"], input[type="date"]').length,
      counter: counter ? counter[0] : null,
      pluralOk,
      isoDatesInPanel: isoDates,
    }
  })
}

function verdict(name, geo) {
  const problems = []
  if (geo.overflowX > 0) problems.push(`horizontal overflow ${geo.overflowX}px`)
  if (geo.unequalButtons.length) problems.push(`unequal buttons: ${JSON.stringify(geo.unequalButtons)}`)
  if (geo.wrappedButtons.length) problems.push(`wrapped buttons: ${JSON.stringify(geo.wrappedButtons)}`)
  if (geo.coveredButtons.length) problems.push(`covered buttons: ${JSON.stringify(geo.coveredButtons)}`)
  if (geo.nativeControls > 0) problems.push(`native controls: ${geo.nativeControls}`)
  if (!geo.pluralOk) problems.push(`plural mismatch: ${geo.counter}`)
  if (geo.isoDatesInPanel > 0) problems.push('ISO date in panel text')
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
    await page.waitForTimeout(400)
    await shot(page, 'catalog-d-undo-toast-1440')
    verdict('undo-toast-1440', await geometry(page))
    await page.getByRole('button', { name: 'Отменить' }).click()
    await page.getByText(/Осталось \d+/).first().waitFor({ timeout: 15_000 })
    report.checks.undoRestored = { ok: true }
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Сделать числами' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await shot(page, 'catalog-d-type-accept-1440')
    verdict('type-accept-1440', await geometry(page))
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    const chip = page.getByRole('button', { name: /Только строки с проблемами/ })
    await chip.click()
    await page.waitForTimeout(300)
    report.checks.filterPressed = (await chip.getAttribute('aria-pressed')) === 'true'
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
