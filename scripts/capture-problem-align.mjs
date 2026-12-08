/**
 * Скрины выравнивания жёлтых блоков проблем на шаге «Листы».
 * 1440 свёрнуто / 1440 раскрыто / 390 / dark + zoom 2× на 3 блоках.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/problem-block-align')
const ART = '/opt/cursor/artifacts'
const STRUCTURE = path.join(ROOT, 'packages/import/fixtures/structure.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(200)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  await copyFile(file, path.join(ART, `${name}.png`))
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openStructure(page) {
  await page.locator('input[type="file"]').setInputFiles(STRUCTURE)
  await page.getByRole('checkbox', { name: 'Отчёт за март' }).waitFor({ timeout: 60_000 })
  await page.getByText('Без проблем').first().waitFor({ timeout: 30_000 })
  await page.locator('[class*="problemBlock"]').first().waitFor({ timeout: 30_000 })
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
      for (const el of document.querySelectorAll('[data-scheme]')) el.setAttribute('data-scheme', 'light')
    })
    await page.waitForTimeout(150)
  }
  await run(page)
  await context.close()
}

const browser = await chromium.launch({ headless: true })
const metrics = { ok: true, checks: [] }

try {
  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openStructure(page)
    await page.getByRole('button', { name: /Ещё \d+/ }).waitFor({ timeout: 10_000 }).catch(() => {})
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'align-blocks-1440')

    // Self-check geometry on 3 blocks — до setContent для zoom.
    const geo = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('[class*="problemBlock"]')].slice(0, 3)
      return blocks.map((block) => {
        const icon = block.querySelector('[class*="problemIcon"]')
        const text = block.querySelector('[class*="problemText"]')
        const btn = block.querySelector('[class*="formActions"] button, .sheetFixHead button, button')
        const ir = icon?.getBoundingClientRect()
        const tr = text?.getBoundingClientRect()
        const br = btn?.getBoundingClientRect()
        const svg = icon?.querySelector('svg')?.getBoundingClientRect()
        return {
          iconLeft: ir?.left ?? null,
          textLeft: tr?.left ?? null,
          btnRight: br?.right ?? null,
          btnWidth: br?.width ?? null,
          iconCenterY: svg ? svg.top + svg.height / 2 : null,
          btnCenterY: br ? br.top + br.height / 2 : null,
        }
      })
    })
    const textLefts = geo.map((g) => g.textLeft).filter((v) => v != null)
    const iconLefts = geo.map((g) => g.iconLeft).filter((v) => v != null)
    const btnRights = geo.map((g) => g.btnRight).filter((v) => v != null)
    const btnWidths = geo.map((g) => g.btnWidth).filter((v) => v != null)
    const textAligned = textLefts.length >= 2 && Math.max(...textLefts) - Math.min(...textLefts) < 1.5
    const iconAligned = iconLefts.length >= 2 && Math.max(...iconLefts) - Math.min(...iconLefts) < 1.5
    const btnRightAligned = btnRights.length >= 2 && Math.max(...btnRights) - Math.min(...btnRights) < 1.5
    const btnSameWidth = btnWidths.length >= 2 && Math.max(...btnWidths) - Math.min(...btnWidths) < 1.5
    const iconTextCenter = geo.length >= 2 && geo.every(
      (g) => g.iconCenterY != null && g.btnCenterY != null && Math.abs(g.iconCenterY - g.btnCenterY) < 3,
    )
    metrics.checks.push({
      name: '1440-collapsed',
      textAligned,
      iconAligned,
      btnRightAligned,
      btnSameWidth,
      iconTextCenter,
      geo,
    })
    if (!textAligned || !iconAligned || !btnRightAligned || !btnSameWidth || !iconTextCenter) metrics.ok = false

    // Zoom 2× на первых 3 жёлтых блоках.
    const box = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('[class*="problemBlock"]')].slice(0, 3)
      if (blocks.length === 0) return null
      const rects = blocks.map((el) => el.getBoundingClientRect())
      const left = Math.min(...rects.map((r) => r.left))
      const top = Math.min(...rects.map((r) => r.top))
      const right = Math.max(...rects.map((r) => r.right))
      const bottom = Math.max(...rects.map((r) => r.bottom))
      return {
        x: Math.max(0, left - 8),
        y: Math.max(0, top - 8),
        width: right - left + 16,
        height: bottom - top + 16,
      }
    })
    if (box) {
      const file = path.join(OUT, 'align-blocks-zoom2x.png')
      await page.screenshot({ path: file, clip: box })
      const buf = await readFile(file)
      await page.setContent(`<!doctype html><canvas id="c"></canvas>
        <script>
          const img = new Image()
          img.onload = () => {
            const c = document.getElementById('c')
            c.width = img.width * 2
            c.height = img.height * 2
            const ctx = c.getContext('2d')
            ctx.imageSmoothingEnabled = false
            ctx.drawImage(img, 0, 0, c.width, c.height)
            window.__done = true
          }
          img.src = 'data:image/png;base64,${buf.toString('base64')}'
        </script>`)
      await page.waitForFunction(() => window.__done)
      const zoomed = await page.locator('#c').screenshot()
      await writeFile(file, zoomed)
      await copyFile(file, path.join(ART, 'align-blocks-zoom2x.png'))
      console.log('ok align-blocks-zoom2x')
    }
  })

  await withPage(browser, { width: 1440, height: 1200 }, 'light', async (page) => {
    await openStructure(page)
    const more = page.getByRole('button', { name: /Ещё \d+/ })
    if (await more.isVisible().catch(() => false)) await more.click()
    await page.waitForTimeout(200)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'align-blocks-expanded-1440')
  })

  await withPage(browser, { width: 390, height: 844 }, 'light', async (page) => {
    await openStructure(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'align-blocks-390')
    const geo = await page.evaluate(() => {
      const blocks = [...document.querySelectorAll('[class*="problemBlock"]')].slice(0, 3)
      return blocks.map((block) => {
        const btn = block.querySelector('button')
        const text = block.querySelector('[class*="problemText"]')
        return {
          textLeft: text?.getBoundingClientRect().left ?? null,
          btnWidth: btn?.getBoundingClientRect().width ?? null,
          contentWidth: block.querySelector('[class*="sheetFix"]')?.getBoundingClientRect().width ?? null,
        }
      })
    })
    const textAligned = Math.max(...geo.map((g) => g.textLeft)) - Math.min(...geo.map((g) => g.textLeft)) < 1.5
    const widths = geo.map((g) => g.btnWidth).filter((v) => v != null)
    const sameWidth = widths.length < 2 || Math.max(...widths) - Math.min(...widths) < 2
    metrics.checks.push({ name: '390', textAligned, sameWidth, geo })
    if (!textAligned || !sameWidth) metrics.ok = false
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'dark', async (page) => {
    await openStructure(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    await shot(page, 'align-blocks-dark-1440')
  })
} finally {
  await browser.close()
}

await writeFile(path.join(OUT, 'selfcheck.json'), JSON.stringify(metrics, null, 2))
await writeFile(path.join(ART, 'align-blocks-selfcheck.json'), JSON.stringify(metrics, null, 2))
console.log(JSON.stringify(metrics, null, 2))
if (!metrics.ok) process.exit(1)
console.log('done →', OUT)
