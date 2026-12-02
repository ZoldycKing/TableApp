/**
 * Self-check: SVG bbox center matches wrapper center ±1px
 * for [data-icon-plate] and .iconButton / [data-icon-button] on key pages.
 */
import { chromium } from 'playwright'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = process.env.SESSION || ''
const TOLERANCE = 1

const PAGES = [
  { path: '/templates/zakazy', name: 'zakazy' },
  { path: '/templates', name: 'templates' },
  { path: '/no-such-page-icon-check', name: '404' },
  { path: '/solutions', name: 'solutions' },
  ...(SESSION ? [{ path: '/apps', name: 'cabinet', auth: true }] : []),
]

function measure(page) {
  return page.evaluate((tolerance) => {
    const failures = []
    const ok = []
    const roots = [
      ...document.querySelectorAll('[data-icon-plate]'),
      ...document.querySelectorAll('button[class*="iconButton"], a[class*="iconButton"], [data-icon-button]'),
      // Rail sidebar / square chrome controls that are icon-only tiles
      ...document.querySelectorAll('button[aria-label], a[aria-label]'),
    ]
    const seen = new Set()
    const filtered = []
    for (const wrap of roots) {
      if (seen.has(wrap)) continue
      seen.add(wrap)
      const svg = wrap.querySelector(':scope > svg, :scope > [class*="icon"] svg, :scope > span > svg')
      if (!svg) continue
      // Skip controls that intentionally mix icon + visible text siblings
      const textSibling = [...wrap.childNodes].some((node) => {
        if (node.nodeType === Node.TEXT_NODE) return node.textContent.trim().length > 0
        if (!(node instanceof HTMLElement)) return false
        if (node.matches('svg, [aria-hidden="true"]')) return false
        const style = getComputedStyle(node)
        if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0' || style.maxWidth === '0px') return false
        return (node.textContent || '').trim().length > 0
      })
      if (textSibling && !wrap.hasAttribute('data-icon-plate') && !String(wrap.className).includes('iconButton')) continue
      const wb = wrap.getBoundingClientRect()
      if (wb.width < 20 || wb.width > 56 || wb.height < 20 || wb.height > 56) continue
      if (Math.abs(wb.width - wb.height) > 14) continue
      filtered.push(wrap)
    }
    // replace roots with filtered for measurement below
    roots.length = 0
    roots.push(...filtered)
    for (const wrap of roots) {
      const svg = wrap.querySelector('svg')
      if (!svg) continue
      const wb = wrap.getBoundingClientRect()
      const sb = svg.getBoundingClientRect()
      if (wb.width < 8 || wb.height < 8 || sb.width < 1) continue
      // Ignore SVGs that are not visually inside the control (menus/portals).
      if (sb.bottom < wb.top || sb.top > wb.bottom || sb.right < wb.left || sb.left > wb.right) continue
      const dx = (sb.left - wb.left + sb.width / 2) - wb.width / 2
      const dy = (sb.top - wb.top + sb.height / 2) - wb.height / 2
      const entry = {
        tag: wrap.tagName.toLowerCase(),
        label: wrap.getAttribute('aria-label')
          || (wrap.hasAttribute('data-icon-plate') ? 'icon-plate' : (wrap.className || '').toString().slice(0, 48)),
        dx: Math.round(dx * 100) / 100,
        dy: Math.round(dy * 100) / 100,
        wrap: `${Math.round(wb.width)}x${Math.round(wb.height)}`,
      }
      if (Math.abs(dx) > tolerance || Math.abs(dy) > tolerance) failures.push(entry)
      else ok.push(entry)
    }
    return { ok: ok.length, failures }
  }, TOLERANCE)
}

const browser = await chromium.launch({ headless: true })
const report = { tolerancePx: TOLERANCE, pages: [], failures: 0 }

for (const item of PAGES) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  if (item.auth && SESSION) {
    await context.addCookies([{
      name: 'tableapp_session',
      value: SESSION,
      url: BASE,
      httpOnly: true,
      secure: false,
    }])
  }
  const page = await context.newPage()
  await page.goto(`${BASE}${item.path}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForTimeout(700)
  if (item.name === 'zakazy') {
    await page.getByRole('heading', { name: /Другие шаблоны/ }).scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForTimeout(200)
  }
  const result = await measure(page)
  report.pages.push({ name: item.name, path: item.path, checked: result.ok + result.failures.length, ok: result.ok, failures: result.failures })
  report.failures += result.failures.length
  for (const fail of result.failures) {
    console.error('FAIL', item.name, fail)
  }
  console.log('page', item.name, 'ok', result.ok, 'fail', result.failures.length)
  await context.close()
}

await browser.close()
console.log(JSON.stringify({ failures: report.failures, pages: report.pages.map((p) => ({ name: p.name, ok: p.ok, fail: p.failures.length })) }, null, 2))
if (report.failures) process.exit(1)
