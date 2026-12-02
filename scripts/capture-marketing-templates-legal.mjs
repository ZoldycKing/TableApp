/**
 * Скрины + self-check: маркетинг часть 2
 * (шаблоны / решения / legal / 404 / error).
 * Базово: 390 + 1440 + dark 1440; для /templates ещё 768 и 1920.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/marketing-templates-legal')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3000'
const HEAD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim()

const BASE_VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]

const TEMPLATE_EXTRA = [
  { name: '768', width: 768, height: 1024 },
  { name: '1920', width: 1920, height: 1080 },
]

const ROUTES = [
  { prefix: 'templates', path: '/templates', extra: true, fullPage: false },
  { prefix: 'templates-zakazy', path: '/templates/zakazy', extra: true, fullPage: true },
  { prefix: 'solutions', path: '/solutions', fullPage: true },
  { prefix: 'solutions-client-portal', path: '/solutions/client-portal', fullPage: true },
  { prefix: 'legal-offer', path: '/legal/offer', fullPage: true },
  { prefix: 'legal-terms', path: '/legal/terms', fullPage: true },
  { prefix: 'legal-privacy', path: '/legal/privacy', fullPage: true },
  { prefix: 'not-found', path: '/__audit_missing_page__', fullPage: true },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

for (const dir of [OUT, ART]) {
  for (const name of await readdir(dir).catch(() => [])) {
    if (dir === OUT && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
    if (dir === ART && name.startsWith('mkt2-') && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
  }
}

const report = {
  head: HEAD,
  capturedAt: new Date().toISOString(),
  shots: [],
  md5: {},
  checks: {},
  failures: [],
}

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

function md5File(buf) {
  return createHash('md5').update(buf).digest('hex')
}

async function forceScheme(page, theme) {
  await page.evaluate((scheme) => {
    document.documentElement.setAttribute('data-theme', scheme)
    document.documentElement.style.colorScheme = scheme
    for (const el of document.querySelectorAll('[data-scheme], [data-brand-scope]')) {
      if (el instanceof HTMLElement) {
        el.setAttribute('data-scheme', scheme)
        el.style.colorScheme = scheme
      }
    }
  }, theme === 'dark' ? 'dark' : 'light')
}

async function preparePage(page) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    for (const el of document.querySelectorAll('[data-reveal]')) {
      el.setAttribute('data-reveal', 'shown')
    }
    if (!document.getElementById('mkt2-hide-dev')) {
      const style = document.createElement('style')
      style.id = 'mkt2-hide-dev'
      style.textContent = `
        #agentation-root, [data-agentation], .agentation, [class*="agentation"],
        nextjs-portal { display: none !important; }
      `
      document.head.appendChild(style)
    }
    for (const el of document.querySelectorAll('nextjs-portal')) {
      if (el instanceof HTMLElement) el.style.display = 'none'
    }
  })
  await page.waitForTimeout(400)
}

async function shot(page, name, fullPage) {
  await preparePage(page)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
  await copyFile(file, path.join(ART, `mkt2-${name}.png`))
  const hash = md5File(await readFile(file))
  report.shots.push(name)
  report.md5[name] = hash
  console.log('ok', name, hash)
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  const page = await context.newPage()
  if (theme === 'dark') {
    await page.addInitScript(() => {
      document.documentElement.setAttribute('data-theme', 'dark')
      document.documentElement.style.colorScheme = 'dark'
    })
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

async function measure(page, route) {
  return page.evaluate((pathName) => {
    const visible = (el) => el instanceof HTMLElement && el.getClientRects().length > 0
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
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05)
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

    const phosphor = [...document.querySelectorAll('svg')].filter(svg => {
      if (!visible(svg)) return false
      const html = svg.outerHTML
      return html.includes('phosphor') || svg.getAttribute('data-phosphor') != null
    }).length

    const onest = getComputedStyle(document.body).fontFamily.toLowerCase().includes('onest')
      || [...document.querySelectorAll('h1,h2,button,a')].slice(0, 40).some(el => getComputedStyle(el).fontFamily.toLowerCase().includes('onest'))

    const bannedHex = [...document.querySelectorAll('body *')].slice(0, 800).some(el => {
      const s = getComputedStyle(el)
      return [s.color, s.backgroundColor, s.borderColor].some(v => /rgb\(\s*63,\s*107,\s*92\s*\)/i.test(v))
    })

    const wraps = [...document.querySelectorAll('[data-variant], a.primary, a.secondary, .navCta, .btn, .actionBtn, .cta')]
      .filter(el => {
        if (!visible(el)) return false
        const style = getComputedStyle(el)
        if (style.whiteSpace === 'nowrap') return false
        return el.scrollHeight > el.clientHeight + 2
      })
      .map(el => (el.textContent || '').trim().slice(0, 40))

    const clips = [...document.querySelectorAll('[data-variant], a.primary, a.secondary, .navCta, .btn, .actionBtn, .cta, .price')]
      .filter(el => {
        if (!visible(el)) return false
        const style = getComputedStyle(el)
        if (style.overflow === 'visible' && style.webkitTextFillColor === 'transparent') return false
        return el.scrollWidth > el.clientWidth + 2 || (style.whiteSpace === 'nowrap' && el.scrollWidth > el.clientWidth + 2)
      })
      .map(el => (el.textContent || el.tagName).trim().slice(0, 40))

    const textSamples = [...document.querySelectorAll('main p, main li, main h1, main h2, main h3, main a, main button, header a, header button')]
      .filter(el => {
        if (!visible(el)) return false
        if (el.closest('[data-elaya-header]')) return false
        if (el.closest('[data-demo-stage], [data-template-showcase] .app, .demo-frame')) return false
        const style = getComputedStyle(el)
        if (style.webkitTextFillColor === 'transparent') return false
        const text = (el.textContent || '').trim()
        return text.length > 0
      })
      .slice(0, 80)
      .map(el => {
        const style = getComputedStyle(el)
        const fg = parseColor(style.color)
        const bg = solidBg(el)
        if (!fg || !bg || fg.a < 0.9) return null
        return { text: (el.textContent || '').trim().slice(0, 24), ratio: contrast(fg, bg) }
      })
      .filter(Boolean)
    const lowContrast = textSamples.filter(s => s.ratio < 4.45).slice(0, 8)

    const theme = document.documentElement.getAttribute('data-theme') || 'light'
    const bodyBg = getComputedStyle(document.body).backgroundColor
    const title = (document.querySelector('main h1')?.textContent || '').trim().slice(0, 80)

    return {
      path: pathName,
      theme,
      bodyBg,
      title,
      phosphor,
      onest,
      bannedHex,
      wraps,
      clips: clips.slice(0, 8),
      lowContrast,
      sampleContrast: textSamples.slice(0, 5).map(s => ({ text: s.text, ratio: +s.ratio.toFixed(2) })),
    }
  }, route)
}

const browser = await chromium.launch({ headless: true })

async function captureRoute(route) {
  const viewports = route.extra ? [...BASE_VIEWPORTS, ...TEMPLATE_EXTRA] : BASE_VIEWPORTS
  for (const vp of viewports) {
    await withPage(browser, vp, 'light', async (page) => {
      await page.goto(`${BASE}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
      await forceScheme(page, 'light')
      await page.waitForTimeout(route.prefix.startsWith('templates') ? 1600 : 700)
      await preparePage(page)
      const key = `${route.prefix}-${vp.name}`
      const metrics = await measure(page, route.path)
      report.checks[key] = metrics
      if (metrics.onest) fail(`${key}:onest`, 'Onest font detected')
      if (metrics.bannedHex) fail(`${key}:sage`, '#3F6B5C detected')
      if (metrics.phosphor) fail(`${key}:phosphor`, String(metrics.phosphor))
      if (metrics.wraps.length) fail(`${key}:wrap`, metrics.wraps.join(' | '))
      if (metrics.clips.length) fail(`${key}:clip`, metrics.clips.join(' | '))
      if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
      if (route.prefix === 'not-found' && !/нет/i.test(metrics.title)) fail(`${key}:title`, metrics.title)
      await shot(page, key, Boolean(route.fullPage))
    })
  }

  const darkVp = BASE_VIEWPORTS.find(v => v.name === '1440')
  await withPage(browser, darkVp, 'dark', async (page) => {
    await page.goto(`${BASE}${route.path}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
    await forceScheme(page, 'dark')
    await page.waitForTimeout(route.prefix.startsWith('templates') ? 1600 : 700)
    await preparePage(page)
    const key = `${route.prefix}-1440-dark`
    const metrics = await measure(page, route.path)
    report.checks[key] = metrics
    if (metrics.theme !== 'dark') fail(`${key}:theme`, metrics.theme)
    if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
    if (metrics.onest) fail(`${key}:onest`, 'Onest font detected')
    if (metrics.phosphor) fail(`${key}:phosphor`, String(metrics.phosphor))
    await shot(page, key, Boolean(route.fullPage))
  })
}

/**
 * Mount `error.tsx` markup in Playwright — no prod route.
 * Borrow token CSS from `/`, then setContent with scripts blocked so Next HMR cannot remount the landing.
 */
async function mountErrorPage(page, theme) {
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  const assets = await page.evaluate(() => {
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map(el => el.href).filter(Boolean)
    const htmlClass = document.documentElement.className
    return { links, htmlClass }
  })
  await page.route('**/*', async (route) => {
    const type = route.request().resourceType()
    if (type === 'script' || type === 'websocket') return route.abort()
    return route.continue()
  })
  const scheme = theme === 'dark' ? 'dark' : 'light'
  const linkTags = assets.links.map(href => `<link rel="stylesheet" href="${href}">`).join('\n')
  await page.setContent(`<!DOCTYPE html>
<html lang="ru" class="${assets.htmlClass}" data-theme="${scheme}" style="color-scheme:${scheme}">
<head>
<meta charset="utf-8"/>
${linkTags}
<style>
  body { margin: 0; background: var(--sc-bg-page); color: var(--sc-text); font-family: var(--font-scatta-sans), var(--sc-font); }
  .errorPage {
    margin: 0 auto; display: flex; min-height: 70vh; width: 100%; max-width: 560px;
    flex-direction: column; justify-content: center; padding: 64px 24px; text-align: center;
    color: var(--sc-text); background: var(--sc-bg-page);
  }
  .errorPage h1 { margin: 0; font-size: 30px; line-height: 36px; font-weight: 600; letter-spacing: -.03em; }
  .errorPage p { margin: 20px 0 0; color: var(--sc-text-2); font-size: 16px; line-height: 24px; }
  .errorActions { display: flex; flex-wrap: wrap; align-items: stretch; justify-content: center; gap: 12px; margin-top: 36px; }
  .errorActions .button {
    flex: 1 1 160px; max-width: 100%; justify-content: center; white-space: nowrap;
    display: inline-flex; align-items: center; gap: 8px; min-height: 42px; padding: 0 18px;
    border: 0; border-radius: var(--sc-radius-md); background: var(--sc-accent); color: var(--sc-on-accent);
    font-size: 14.5px; font-weight: 500; line-height: 1; text-decoration: none; cursor: pointer;
    font-family: inherit;
  }
  .errorActions .button[data-variant='secondary'] {
    background: transparent; color: var(--sc-text); box-shadow: inset 0 0 0 1px var(--sc-border);
  }
</style>
</head>
<body>
  <main class="errorPage">
    <h1>Страница не открылась</h1>
    <p>Что-то не сработало на нашей стороне. Данные это не затронуло — попробуйте ещё раз.</p>
    <div class="errorActions">
      <button type="button" class="button" data-variant="primary">Попробовать снова</button>
      <a href="/" class="button" data-variant="secondary">На главную</a>
    </div>
  </main>
</body>
</html>`, { waitUntil: 'domcontentloaded' })
  await forceScheme(page, scheme)
  await page.waitForTimeout(200)
  const title = await page.locator('main h1').textContent()
  if (!/не открылась/i.test(title || '')) {
    throw new Error(`error mount failed: got "${title}"`)
  }
}

async function captureErrorShots() {
  for (const vp of BASE_VIEWPORTS) {
    await withPage(browser, vp, 'light', async (page) => {
      await mountErrorPage(page, 'light')
      await preparePage(page)
      const key = `error-${vp.name}`
      const metrics = await measure(page, 'playwright://error')
      report.checks[key] = metrics
      if (!/не открылась/i.test(metrics.title)) fail(`${key}:title`, metrics.title)
      if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
      if (metrics.wraps.length) fail(`${key}:wrap`, metrics.wraps.join(' | '))
      await shot(page, key, true)
    })
  }
  const darkVp = BASE_VIEWPORTS.find(v => v.name === '1440')
  await withPage(browser, darkVp, 'dark', async (page) => {
    await mountErrorPage(page, 'dark')
    await preparePage(page)
    const key = 'error-1440-dark'
    const metrics = await measure(page, 'playwright://error')
    report.checks[key] = metrics
    if (metrics.theme !== 'dark') fail(`${key}:theme`, metrics.theme)
    if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
    await shot(page, key, true)
  })
}

async function captureImportGuide() {
  const vp = { name: '1440', width: 1440, height: 900 }
  for (const theme of ['light', 'dark']) {
    await withPage(browser, vp, theme, async (page) => {
      await page.goto(`${BASE}/how-it-works`, { waitUntil: 'domcontentloaded', timeout: 90000 })
      await forceScheme(page, theme)
      await page.waitForTimeout(700)
      await preparePage(page)
      const link = page.getByRole('link', { name: 'Как перенести свою таблицу' })
      await link.click()
      await page.getByRole('dialog').waitFor({ state: 'visible', timeout: 10000 })
      await page.waitForTimeout(400)
      const key = theme === 'dark' ? 'import-guide-1440-dark' : 'import-guide-1440'
      const metrics = await measure(page, '/how-it-works#import-guide')
      report.checks[key] = metrics
      if (theme === 'dark' && metrics.theme !== 'dark') fail(`${key}:theme`, metrics.theme)
      if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
      if (metrics.onest) fail(`${key}:onest`, 'Onest font detected')
      await shot(page, key, false)
    })
  }
}

for (const route of ROUTES) {
  await captureRoute(route)
}
await captureErrorShots()
await captureImportGuide()

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'mkt2-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ failures: report.failures.length, shots: report.shots.length }, null, 2))
if (report.failures.length) process.exit(1)
