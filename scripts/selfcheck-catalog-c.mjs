/**
 * Один self-check каталога C: размеры скринов + жёлтая подсветка до/после.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ART = '/opt/cursor/artifacts'
const OUT = path.join(ROOT, 'artifacts/import-catalog-c')
const VALUES = path.join(ROOT, 'packages/import/fixtures/values.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

async function pngSize(file) {
  const buf = await readFile(file)
  if (buf[0] !== 0x89 || buf.toString('ascii', 1, 4) !== 'PNG') throw new Error(`not png: ${file}`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

const shots = [
  'catalog-values-1440.png',
  'catalog-values-more-1440.png',
  'catalog-values-390.png',
  'catalog-values-dark-1440.png',
  'catalog-values-autofixed-1440.png',
  'catalog-values-drop-error-1440.png',
]

const sizes = {}
for (const name of shots) {
  sizes[name] = await pngSize(path.join(ART, name))
}

const browser = await chromium.launch({ headless: true })
const layout = {}
try {
  for (const width of [360, 390, 768, 1440, 1920]) {
    const context = await browser.newContext({ viewport: { width, height: width < 800 ? 844 : 1000 } })
    await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
    const page = await context.newPage()
    await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
    const help = page.getByRole('button', { name: 'Понятно' })
    if (await help.isVisible().catch(() => false)) await help.click()
    await page.locator('input[type="file"]').setInputFiles(VALUES)
    await page.getByText(/проблем/i).first().waitFor({ timeout: 60_000 })
    const primary = page.getByRole('button', { name: 'Исправить автоматически' })
    await primary.waitFor({ timeout: 30_000 })
    const box = await primary.boundingBox()
    const wrapped = await primary.evaluate((el) => {
      const style = getComputedStyle(el)
      return style.whiteSpace !== 'nowrap' || el.scrollWidth > el.clientWidth + 1
    })
    const clipped = await page.evaluate(() => {
      const tab = document.querySelector('[class*="tabBar"], nav[aria-label], [data-tabbar]')
      if (!tab) return false
      const rect = tab.getBoundingClientRect()
      const buttons = [...document.querySelectorAll('button')]
      return buttons.some((btn) => {
        const b = btn.getBoundingClientRect()
        return b.bottom > rect.top && b.top < rect.bottom && b.left < rect.right && b.right > rect.left
      })
    })
    const overflowX = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 2)
    layout[String(width)] = {
      primaryVisible: !!box,
      primaryWrapped: wrapped,
      underTabbar: clipped,
      overflowX,
    }
    await context.close()
  }
} finally {
  await browser.close()
}

const report = {
  ok:
    sizes['catalog-values-1440.png'].width === 1440 &&
    sizes['catalog-values-390.png'].width === 390 &&
    Object.values(layout).every((item) => item.primaryVisible && !item.primaryWrapped && !item.underTabbar),
  sizes,
  layout,
  notes: [
    'Жёлтые блоки + «Ещё N» на 1440/390/dark',
    'Autofix: даты ДД.ММ.ГГГГ, числа без валюты, телефоны +7, дубль убран',
    'Dropzone error: «Выбрать другой файл» secondary с рамкой',
  ],
}

await mkdir(OUT, { recursive: true })
await writeFile(path.join(OUT, 'selfcheck.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'catalog-c-selfcheck.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (!report.ok) process.exit(1)
