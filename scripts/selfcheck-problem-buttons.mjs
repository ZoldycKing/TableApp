/**
 * Self-check кнопок в жёлтых блоках и сводках (#77 + #78):
 * «Показать» и «Исправить автоматически» — одна высота, у secondary есть рамка;
 * кнопки в блоках значений — одна ширина и одна вертикаль.
 */
import { chromium } from 'playwright'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/problem-buttons')
const STRUCTURE = path.join(ROOT, 'packages/import/fixtures/structure.xlsx')
const VALUES = path.join(ROOT, 'packages/import/fixtures/values.xlsx')
const PASSWORD = path.join(ROOT, 'packages/import/fixtures/password.xls')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })

async function open(browser, viewport, theme) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark'
      for (const el of document.querySelectorAll('[data-scheme]')) el.setAttribute('data-scheme', 'light')
    })
    await page.waitForTimeout(200)
  }
  return { context, page }
}

function boxInfo(el) {
  if (!el) return null
  const r = el.getBoundingClientRect()
  const s = getComputedStyle(el)
  return {
    text: el.textContent.trim(),
    height: Math.round(r.height * 10) / 10,
    width: Math.round(r.width * 10) / 10,
    top: Math.round(r.top * 10) / 10,
    centerY: Math.round((r.top + r.height / 2) * 10) / 10,
    boxShadow: s.boxShadow,
    hasBorder: /0px 0px 0px 1px inset/.test(s.boxShadow),
    bg: s.backgroundColor,
    color: s.color,
  }
}

const browser = await chromium.launch({ headless: true })
const report = { ok: true, checks: [] }
const fail = (msg) => {
  report.ok = false
  report.checks.push({ name: msg, ok: false })
}

try {
  for (const [label, viewport, theme] of [
    ['sheets-1440', { width: 1440, height: 1000 }, 'light'],
    ['sheets-390', { width: 390, height: 844 }, 'light'],
    ['sheets-dark-1440', { width: 1440, height: 1000 }, 'dark'],
  ]) {
    const { context, page } = await open(browser, viewport, theme)
    await page.locator('input[type="file"]').setInputFiles(STRUCTURE)
    await page.getByRole('checkbox', { name: 'Отчёт за март' }).waitFor({ timeout: 60_000 })
    const bar = page.locator('[class*="problemBar"]').first()
    const primary = bar.getByRole('button', { name: 'Исправить автоматически' })
    const show = bar.getByRole('button', { name: 'Показать' })
    await show.waitFor({ timeout: 15_000 })
    const p = await primary.evaluate(boxInfo, await primary.elementHandle())
    const s = await show.evaluate(boxInfo, await show.elementHandle())
    report.checks.push({ name: label, primary: p, show: s })
    if (!s.hasBorder) fail(`${label}: «Показать» без рамки`)
    if (Math.abs(p.height - s.height) > 0.5) fail(`${label}: высота «Показать» ${s.height} ≠ primary ${p.height}`)
    if (Math.abs(p.centerY - s.centerY) > 0.5) fail(`${label}: «Показать» не на одной линии с primary`)
    await bar.screenshot({ path: path.join(OUT, `${label}-problembar.png`) })
    await context.close()
  }

  {
    const { context, page } = await open(browser, { width: 1440, height: 900 }, 'light')
    await page.locator('input[type="file"]').setInputFiles({
      name: 'secret.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: await readFile(PASSWORD),
    })
    const btn = page.getByRole('button', { name: 'Выбрать другой файл' })
    await btn.waitFor({ timeout: 30_000 })
    const info = await btn.evaluate(boxInfo, await btn.elementHandle())
    report.checks.push({ name: 'dropzone-1440', button: info })
    if (!info.hasBorder) fail('dropzone: «Выбрать другой файл» без рамки')
    await context.close()
  }

  for (const [label, viewport, theme] of [
    ['values-1440', { width: 1440, height: 1000 }, 'light'],
    ['values-390', { width: 390, height: 844 }, 'light'],
    ['values-dark-1440', { width: 1440, height: 1000 }, 'dark'],
  ]) {
    const { context, page } = await open(browser, viewport, theme)
    await page.locator('input[type="file"]').setInputFiles(VALUES)
    await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
    const blocks = await page.locator('[class*="problemBlock"]').evaluateAll((els) =>
      els.slice(0, 3).map((block) => {
        const btn = block.querySelector('button')
        const icon = block.querySelector('[class*="problemIcon"]')
        const text = block.querySelector('[class*="problemText"]')
        const ir = icon?.getBoundingClientRect()
        const br = btn?.getBoundingClientRect()
        const tr = text?.getBoundingClientRect()
        const ts = text ? getComputedStyle(text) : null
        const firstLineCenter = tr && ts
          ? tr.top + parseFloat(ts.paddingTop) + parseFloat(ts.lineHeight) / 2
          : null
        return {
          sideBySide: br && tr ? Math.abs(br.top - tr.top) < 40 : false,
          firstLineCenter: firstLineCenter ? Math.round(firstLineCenter * 10) / 10 : null,
          btnWidth: br ? Math.round(br.width * 10) / 10 : null,
          btnRight: br ? Math.round(br.right * 10) / 10 : null,
          btnCenterY: br ? Math.round((br.top + br.height / 2) * 10) / 10 : null,
          iconCenterY: ir ? Math.round((ir.top + ir.height / 2) * 10) / 10 : null,
          textLeft: tr ? Math.round(tr.left * 10) / 10 : null,
          hasBorder: btn ? /0px 0px 0px 1px inset/.test(getComputedStyle(btn).boxShadow) : false,
        }
      }),
    )
    report.checks.push({ name: label, blocks })
    if (blocks.length === 0) fail(`${label}: нет жёлтых блоков значений`)
    const widths = new Set(blocks.map((b) => b.btnWidth))
    const rights = new Set(blocks.map((b) => b.btnRight))
    const textLefts = new Set(blocks.map((b) => b.textLeft))
    if (widths.size > 1) fail(`${label}: разная ширина кнопок ${[...widths].join(', ')}`)
    if (rights.size > 1) fail(`${label}: правый край кнопок не совпадает`)
    if (textLefts.size > 1) fail(`${label}: текст блоков не на одной вертикали`)
    for (const b of blocks) {
      const target = b.sideBySide ? b.btnCenterY : b.firstLineCenter
      if (Math.abs(b.iconCenterY - target) > 2) fail(`${label}: иконка не по центру ${b.sideBySide ? 'кнопки' : 'первой строки'}`)
      if (!b.hasBorder) fail(`${label}: кнопка блока без рамки`)
    }
    if (label === 'values-1440') await page.locator('[class*="problemBlock"]').first().screenshot({ path: path.join(OUT, 'values-block-1440.png') })
    await context.close()
  }
} finally {
  await browser.close()
}

await writeFile(path.join(OUT, 'selfcheck.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (!report.ok) process.exitCode = 1
