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

async function resolveKitFontUrl(browser) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
  const page = await context.newPage()
  try {
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 90000 })
    const url = await page.evaluate(() => {
      for (const sheet of document.styleSheets) {
        let rules
        try { rules = sheet.cssRules } catch { continue }
        for (const rule of rules) {
          if (!(rule instanceof CSSFontFaceRule)) continue
          const family = rule.style.getPropertyValue('font-family').toLowerCase()
          if (!/scatta|plex|ibm/.test(family)) continue
          const src = rule.style.getPropertyValue('src')
          const match = src.match(/url\(["']?([^"')]+)["']?\)/)
          if (match?.[1]) return match[1]
        }
      }
      return null
    })
    if (!url) return `${BASE}/_next/static/media/ibm_plex_sans.p.01a67vwoa-vzh.woff2`
    return url.startsWith('http') ? url : new URL(url, BASE).href
  } finally {
    await context.close()
  }
}

/**
 * Mount `error.tsx` markup in Playwright — no prod route.
 * Standalone HTML with kit tokens + local kit font face.
 */
async function mountErrorPage(page, theme, fontUrl) {
  const scheme = theme === 'dark' ? 'dark' : 'light'
  const tokens = scheme === 'dark'
    ? {
        page: '#16171A', text: '#ECECEE', text2: '#A1A1AA', border: '#2C2D33',
        accent: '#266DF0', onAccent: '#FFFFFF', radius: '10px',
      }
    : {
        page: '#F6F4EF', text: '#141516', text2: '#2B2D30', border: '#E3E3DF',
        accent: '#266DF0', onAccent: '#FFFFFF', radius: '10px',
      }
  await page.setContent(`<!DOCTYPE html>
<html lang="ru" data-theme="${scheme}" style="color-scheme:${scheme}">
<head>
<meta charset="utf-8"/>
<style>
  @font-face {
    font-family: 'Scatta Sans';
    src: url('${fontUrl}') format('woff2');
    font-weight: 100 700;
    font-style: normal;
    font-display: swap;
  }
  :root {
    --font-scatta-sans: 'Scatta Sans';
    --sc-font: 'Scatta Sans', 'IBM Plex Sans', system-ui, sans-serif;
    --sc-bg-page: ${tokens.page};
    --sc-text: ${tokens.text};
    --sc-text-2: ${tokens.text2};
    --sc-border: ${tokens.border};
    --sc-accent: ${tokens.accent};
    --sc-on-accent: ${tokens.onAccent};
    --sc-radius-md: ${tokens.radius};
  }
  body {
    margin: 0;
    background: var(--sc-bg-page);
    color: var(--sc-text);
    font-family: var(--sc-font);
    -webkit-font-smoothing: antialiased;
  }
  .errorPage {
    margin: 0 auto; display: flex; min-height: 70vh; width: 100%; max-width: 560px;
    flex-direction: column; justify-content: center; padding: 64px 24px; text-align: center;
    font-family: var(--sc-font);
  }
  .errorBrand {
    display: inline-flex; align-self: center; align-items: center; gap: 0.45em;
    margin-bottom: 32px; color: inherit; text-decoration: none;
    font-weight: 600; font-size: 20px; letter-spacing: -0.03em; line-height: 1;
  }
  .errorBrand svg { display: block; }
  .errorPage h1 { margin: 0; font-size: 30px; line-height: 36px; font-weight: 600; letter-spacing: -.03em; }
  .errorPage p { margin: 20px 0 0; color: var(--sc-text-2); font-size: 16px; line-height: 24px; }
  .errorActions {
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px;
    width: 100%; max-width: 24rem; margin: 36px auto 0;
  }
  .errorActions .button {
    box-sizing: border-box;
    width: 100%; min-width: 0; justify-content: center; white-space: nowrap;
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
    <a href="/" class="errorBrand" aria-label="Scatta — на главную">
      <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
        <rect x="2" y="2" width="9" height="9" rx="2.2" fill="currentColor"></rect>
        <rect x="13" y="2" width="9" height="9" rx="2.2" fill="currentColor"></rect>
        <rect x="2" y="13" width="9" height="9" rx="2.2" fill="currentColor"></rect>
        <rect x="13" y="13" width="9" height="9" rx="4.5" fill="var(--sc-accent)"></rect>
      </svg>
      <span aria-hidden>Scatta</span>
    </a>
    <h1>Страница не открылась</h1>
    <p>Что-то не сработало на нашей стороне. Данные это не затронуло — попробуйте ещё раз.</p>
    <div class="errorActions">
      <button type="button" class="button" data-variant="primary">Попробовать снова</button>
      <a href="/" class="button" data-variant="secondary">На главную</a>
    </div>
  </main>
</body>
</html>`, { waitUntil: 'domcontentloaded' })
  await page.evaluate(async (href) => {
    try { await document.fonts.load('600 30px "Scatta Sans"'); await document.fonts.ready } catch { /* ignore */ }
    void href
  }, fontUrl)
}

async function captureErrorShots(fontUrl) {
  for (const theme of ['light', 'dark']) {
    for (const vp of BASE_VIEWPORTS) {
      await withPage(browser, vp, theme, async (page) => {
        await mountErrorPage(page, theme, fontUrl)
        await preparePage(page)
        const key = theme === 'dark' ? `error-${vp.name}-dark` : `error-${vp.name}`
        const metrics = await measure(page, 'playwright://error')
        report.checks[key] = metrics
        if (!/не открылась/i.test(metrics.title)) fail(`${key}:title`, metrics.title)
        if (theme === 'dark' && metrics.theme !== 'dark') fail(`${key}:theme`, metrics.theme)
        if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
        if (metrics.wraps.length) fail(`${key}:wrap`, metrics.wraps.join(' | '))
        const family = await page.evaluate(() => getComputedStyle(document.querySelector('h1')).fontFamily.toLowerCase())
        if (!/scatta|plex|ibm/.test(family)) fail(`${key}:font`, family)
        const widths = await page.evaluate(() => {
          const buttons = [...document.querySelectorAll('.errorActions .button')]
          return buttons.map(el => Math.round(el.getBoundingClientRect().width))
        })
        if (widths.length === 2 && Math.abs(widths[0] - widths[1]) > 1) {
          fail(`${key}:btn-width`, widths.join(' vs '))
        }
        await shot(page, key, true)
      })
    }
  }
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

const kitFontUrl = await resolveKitFontUrl(browser)
console.log('kit font', kitFontUrl)

for (const route of ROUTES) {
  await captureRoute(route)
}
await captureErrorShots(kitFontUrl)
await captureImportGuide()

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'mkt2-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ failures: report.failures.length, shots: report.shots.length }, null, 2))
if (report.failures.length) process.exit(1)
