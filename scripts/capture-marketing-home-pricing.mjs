/**
 * Скрины + self-check: главная и тарифы (маркетинг, часть 1).
 * Viewports: 390 / 768 / 1440 / 1920 + dark 1440.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execSync } from 'node:child_process'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/marketing-home-pricing')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const HEAD = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim()

const OLD_MD5 = {
  'landing-390': 'f62bc932f220fd6cf0b5f10df4252e70',
  'landing-1440': '10c80c7d44448dcd706429e919d6e923',
  'pricing-390': '4d4c897b7ea18b22b1ebe348635ae111',
  'pricing-1440': '8062d76de480aad0783275f18858c2fb',
}

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

for (const dir of [OUT, ART]) {
  for (const name of await readdir(dir).catch(() => [])) {
    if (dir === OUT && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
    if (dir === ART && name.startsWith('mkt-') && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
  }
}

const report = {
  head: HEAD,
  capturedAt: new Date().toISOString(),
  shots: [],
  md5: {},
  md5Fresh: {},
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
  })
  await page.waitForTimeout(400)
}

async function shot(page, name) {
  await preparePage(page)
  const file = path.join(OUT, `${name}.png`)
  const fullPage = name.startsWith('pricing-')
  await page.screenshot({ path: file, fullPage })
  await copyFile(file, path.join(ART, `mkt-${name}.png`))
  const hash = md5File(await readFile(file))
  report.shots.push(name)
  report.md5[name] = hash
  const oldKey = name.replace('home-', 'landing-').replace('-light', '')
  const old = OLD_MD5[oldKey] || OLD_MD5[name.replace('home-', 'landing-')]
  if (old) {
    report.md5Fresh[name] = hash !== old
    if (hash === old) fail(`stale:${name}`, `md5 matches old audit shot ${old}`)
  }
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
      document.documentElement.setAttribute('data-theme', 'light')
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

    const natives = [...document.querySelectorAll('select, input[type="date"], input[type="datetime-local"], input[type="time"], input[type="checkbox"]')]
      .filter(visible).length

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

    const primaries = [...document.querySelectorAll('[data-variant="primary"], a.primary, button.primary, .navCta, .btn')]
      .filter(visible)
      .map(el => {
        const bg = parseColor(getComputedStyle(el).backgroundColor)
        return { text: (el.textContent || '').trim().slice(0, 40), bg }
      })

    const wraps = [...document.querySelectorAll('[data-variant], a.primary, a.secondary, .navCta, .btn, .actionBtn, .cta')]
      .filter(el => {
        if (!visible(el)) return false
        const style = getComputedStyle(el)
        if (style.whiteSpace === 'nowrap') return false
        return el.scrollHeight > el.clientHeight + 2
      })
      .map(el => (el.textContent || '').trim().slice(0, 40))

    const clips = [...document.querySelectorAll('[data-variant], a.primary, a.secondary, .navCta, .btn, .actionBtn, .cta, .price, article .fit')]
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
        // Skip decorative mock UI inside landing stage cards — measured separately via page tokens.
        if (el.closest('.hb, .hc, .hk, .hn, .frame, .tc, .phone, .peek, .toast, .deco')) return false
        // Floating translucent marketing chrome: solidBg walks through glass to the wrong plane.
        if (el.closest('[data-elaya-header]')) return false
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

    const pricingCards = pathName.includes('pricing')
      ? [...document.querySelectorAll('article')].filter(el => el.querySelector('h2') && visible(el))
      : []
    const rows = new Map()
    for (const el of pricingCards) {
      const top = Math.round(el.getBoundingClientRect().top)
      const key = [...rows.keys()].find(k => Math.abs(k - top) <= 2) ?? top
      if (!rows.has(key)) rows.set(key, [])
      rows.get(key).push(el)
    }
    const rowReports = [...rows.values()].map(group => {
      const heights = group.map(el => Math.round(el.getBoundingClientRect().height))
      const bottoms = group.map(el => {
        const cta = [...el.querySelectorAll('a, button')].at(-1)
        return cta ? Math.round(cta.getBoundingClientRect().bottom) : null
      }).filter(v => v != null)
      const widths = group.map(el => {
        const cta = [...el.querySelectorAll('a, button')].at(-1)
        return cta ? Math.round(cta.getBoundingClientRect().width) : null
      }).filter(v => v != null)
      return {
        heights,
        equalHeights: heights.length <= 1 || Math.max(...heights) - Math.min(...heights) <= 2,
        alignedCtas: bottoms.length <= 1 || Math.max(...bottoms) - Math.min(...bottoms) <= 2,
        equalCtaWidths: widths.length <= 1 || Math.max(...widths) - Math.min(...widths) <= 2,
      }
    })
    const equalHeights = rowReports.every(r => r.equalHeights)
    const alignedCtas = rowReports.every(r => r.alignedCtas)
    const equalCtaWidths = rowReports.every(r => r.equalCtaWidths)
    const cardHeights = rowReports.flatMap(r => r.heights)

    const theme = document.documentElement.getAttribute('data-theme') || 'light'
    const bodyBg = getComputedStyle(document.body).backgroundColor

    return {
      path: pathName,
      theme,
      bodyBg,
      natives,
      phosphor,
      onest,
      bannedHex,
      wraps,
      clips: clips.slice(0, 8),
      lowContrast,
      cardHeights,
      equalHeights,
      alignedCtas,
      equalCtaWidths,
      primaries: primaries.slice(0, 8),
      sampleContrast: textSamples.slice(0, 5).map(s => ({ text: s.text, ratio: +s.ratio.toFixed(2) })),
    }
  }, route)
}

const browser = await chromium.launch({ headless: true })

async function captureRoute(route, prefix) {
  for (const vp of VIEWPORTS) {
    await withPage(browser, vp, 'light', async (page) => {
      await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 90000 })
      await forceScheme(page, 'light')
      // Home hero GSAP finishes the range + mock CTA; wait so shots are stable.
      await page.waitForTimeout(prefix === 'home' ? 2800 : 800)
      await preparePage(page)
      const key = `${prefix}-${vp.name}`
      const metrics = await measure(page, route)
      report.checks[key] = metrics
      if (metrics.natives !== 0) fail(`${key}:natives`, String(metrics.natives))
      if (metrics.onest) fail(`${key}:onest`, 'Onest font detected')
      if (metrics.bannedHex) fail(`${key}:sage`, '#3F6B5C detected')
      if (metrics.wraps.length) fail(`${key}:wrap`, metrics.wraps.join(' | '))
      if (metrics.clips.length) fail(`${key}:clip`, metrics.clips.join(' | '))
      if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
      if (prefix === 'pricing' && !metrics.equalHeights) fail(`${key}:card-height`, JSON.stringify(metrics.cardHeights))
      if (prefix === 'pricing' && !metrics.alignedCtas) fail(`${key}:cta-align`, 'CTA bottoms not aligned')
      if (prefix === 'pricing' && !metrics.equalCtaWidths) fail(`${key}:cta-width`, 'CTA widths differ')
      await shot(page, key)
    })
  }

  const darkVp = VIEWPORTS.find(v => v.name === '1440')
  await withPage(browser, darkVp, 'dark', async (page) => {
    await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle', timeout: 90000 })
    await forceScheme(page, 'dark')
    await page.waitForTimeout(prefix === 'home' ? 2800 : 800)
    await preparePage(page)
    const key = `${prefix}-1440-dark`
    const metrics = await measure(page, route)
    report.checks[key] = metrics
    if (metrics.theme !== 'dark') fail(`${key}:theme`, metrics.theme)
    if (metrics.natives !== 0) fail(`${key}:natives`, String(metrics.natives))
    if (metrics.lowContrast.length) fail(`${key}:contrast`, JSON.stringify(metrics.lowContrast))
    if (prefix === 'pricing' && !metrics.equalHeights) fail(`${key}:card-height`, JSON.stringify(metrics.cardHeights))
    if (prefix === 'pricing' && !metrics.alignedCtas) fail(`${key}:cta-align`, 'CTA bottoms not aligned')
    await shot(page, key)
  })
}

await captureRoute('/', 'home')
await captureRoute('/pricing', 'pricing')

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'mkt-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ head: HEAD, failures: report.failures.length, shots: report.shots.length }, null, 2))
if (report.failures.length) process.exit(1)
