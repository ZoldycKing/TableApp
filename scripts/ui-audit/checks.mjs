/**
 * In-page and Node-side audit checks. Pure observation — no product fixes.
 */
import { BAD_RU_COUNT_RES, OWNER_ONLY_MARKERS, PRIMARY_BLUE_RE } from './routes.mjs'

const AXE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/axe-core/4.10.2/axe.min.js'

export function attachCollectors(page) {
  const consoleErrors = []
  const failedRequests = []
  page.on('console', msg => {
    if (msg.type() === 'error') consoleErrors.push(String(msg.text()).slice(0, 400))
  })
  page.on('pageerror', err => {
    consoleErrors.push(String(err?.message || err).slice(0, 400))
  })
  page.on('response', res => {
    const status = res.status()
    if (status >= 400) {
      const url = res.url()
      if (/favicon|hot-update|sourcemap/i.test(url)) return
      failedRequests.push({ status, url: url.slice(0, 300) })
    }
  })
  return { consoleErrors, failedRequests }
}

export async function runDomChecks(page, { client = false, viewportId }) {
  return page.evaluate(async ({ client, viewportId, ownerMarkers, primaryBlueRe, badRu }) => {
    const issues = []
    const vw = window.innerWidth
    const vh = window.innerHeight
    const docEl = document.documentElement
    const body = document.body

    // Horizontal overflow
    if (docEl.scrollWidth > docEl.clientWidth + 1 || body.scrollWidth > body.clientWidth + 1) {
      issues.push({
        check: 'horizontal-overflow',
        severity: 'major',
        detail: `scrollWidth=${Math.max(docEl.scrollWidth, body.scrollWidth)} clientWidth=${docEl.clientWidth}`,
      })
    }

    const visible = (el) => {
      const st = getComputedStyle(el)
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false
      const r = el.getBoundingClientRect()
      return r.width > 1 && r.height > 1
    }

    const textish = [...document.querySelectorAll('p,span,a,button,h1,h2,h3,h4,li,label,td,th,[role="button"]')]
      .filter(visible)

    // Truncation without ellipsis
    for (const el of textish.slice(0, 400)) {
      if (el.scrollWidth <= el.clientWidth + 1) continue
      const st = getComputedStyle(el)
      const ellipsis = st.textOverflow === 'ellipsis' || st.webkitLineClamp && st.webkitLineClamp !== 'none'
      if (!ellipsis) {
        issues.push({
          check: 'truncation-no-ellipsis',
          severity: 'minor',
          detail: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
        })
        if (issues.filter(i => i.check === 'truncation-no-ellipsis').length >= 8) break
      }
    }

    // Overlaps among interactive + heading text
    const boxes = [...document.querySelectorAll('button,a,[role="button"],h1,h2,input,textarea,select')]
      .filter(visible)
      .map(el => {
        const r = el.getBoundingClientRect()
        return { el, r, text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40) }
      })
      .filter(x => x.r.width > 4 && x.r.height > 4 && x.r.bottom > 0 && x.r.top < vh && x.r.left < vw && x.r.right > 0)

    const overlapPairs = []
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r
        const b = boxes[j].r
        const ox = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left))
        const oy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
        if (ox > 2 && oy > 2) {
          // Ignore nested (parent/child)
          if (boxes[i].el.contains(boxes[j].el) || boxes[j].el.contains(boxes[i].el)) continue
          overlapPairs.push(`${boxes[i].text || boxes[i].el.tagName} ∩ ${boxes[j].text || boxes[j].el.tagName}`)
        }
      }
      if (overlapPairs.length >= 10) break
    }
    if (overlapPairs.length) {
      issues.push({
        check: 'overlap',
        severity: 'major',
        detail: overlapPairs.slice(0, 5).join('; '),
      })
    }

    // Mobile tab bar occlusion
    if (viewportId === '390') {
      const tab = document.querySelector('[data-mobile-tabbar], nav[data-phone-tabs], [class*="phoneTabs"], [class*="tabBar"]')
      if (tab && visible(tab)) {
        const tabTop = tab.getBoundingClientRect().top
        const victims = [...document.querySelectorAll('button,a,input,h1,h2')]
          .filter(visible)
          .filter(el => {
            if (tab.contains(el)) return false
            const r = el.getBoundingClientRect()
            return r.bottom > tabTop + 2 && r.top < vh
          })
          .slice(0, 5)
        if (victims.length) {
          issues.push({
            check: 'under-tabbar',
            severity: 'major',
            detail: victims.map(el => (el.textContent || el.tagName).replace(/\s+/g, ' ').trim().slice(0, 40)).join(', '),
          })
        }
      }
    }

    // Uneven cards in a row
    const cardHosts = [...document.querySelectorAll('[class*="grid"], [data-card-grid], section')]
    for (const host of cardHosts.slice(0, 40)) {
      const cards = [...host.children].filter(el => {
        if (!visible(el)) return false
        const r = el.getBoundingClientRect()
        return r.width > 80 && r.height > 60
      })
      if (cards.length < 2) continue
      // group by approximate top
      const rows = new Map()
      for (const card of cards) {
        const top = Math.round(card.getBoundingClientRect().top / 8) * 8
        if (!rows.has(top)) rows.set(top, [])
        rows.get(top).push(card)
      }
      for (const row of rows.values()) {
        if (row.length < 2) continue
        const heights = row.map(el => Math.round(el.getBoundingClientRect().height))
        const max = Math.max(...heights)
        const min = Math.min(...heights)
        if (max - min > 4) {
          issues.push({
            check: 'uneven-card-heights',
            severity: 'minor',
            detail: `heights=${heights.join(',')}`,
          })
          break
        }
      }
    }

    // Uneven button heights in a flex/grid row
    for (const host of [...document.querySelectorAll('div,form,header,footer')].slice(0, 80)) {
      const buttons = [...host.querySelectorAll(':scope > button, :scope > a[role="button"], :scope > a.button')]
        .filter(visible)
      if (buttons.length < 2) continue
      const tops = buttons.map(b => Math.round(b.getBoundingClientRect().top))
      if (Math.max(...tops) - Math.min(...tops) > 6) continue
      const heights = buttons.map(b => Math.round(b.getBoundingClientRect().height))
      if (Math.max(...heights) - Math.min(...heights) > 2) {
        issues.push({
          check: 'uneven-button-heights',
          severity: 'minor',
          detail: `heights=${heights.join(',')}`,
        })
        break
      }
    }

    // Native form controls
    const natives = [...document.querySelectorAll('select, input[type="checkbox"], input[type="radio"], input[type="date"], input[type="datetime-local"], input[type="time"]')]
      .filter(visible)
    if (natives.length) {
      issues.push({
        check: 'native-controls',
        severity: 'major',
        detail: natives.slice(0, 6).map(el => `${el.tagName.toLowerCase()}${el.type ? `[${el.type}]` : ''}`).join(', '),
      })
    }

    // Broken images
    const brokenImgs = [...document.images].filter(img => visible(img) && img.complete && img.naturalWidth === 0)
    if (brokenImgs.length) {
      issues.push({
        check: 'broken-image',
        severity: 'major',
        detail: brokenImgs.slice(0, 4).map(img => img.src.slice(0, 120)).join('; '),
      })
    }

    // Bad Russian counts
    const text = (body?.innerText || '').replace(/\s+/g, ' ')
    for (const source of badRu) {
      const re = new RegExp(source.source, source.flags)
      const m = text.match(re)
      if (m) {
        issues.push({
          check: 'bad-ru-plural',
          severity: 'major',
          detail: m[0],
        })
      }
    }

    // Owner-only chrome on client
    if (client) {
      for (const marker of ownerMarkers) {
        if (text.includes(marker)) {
          issues.push({
            check: 'owner-chrome-on-client',
            severity: 'blocker',
            detail: marker,
          })
        }
      }
    }

    // More than one filled blue primary
    const primaryRe = new RegExp(primaryBlueRe.source, primaryBlueRe.flags)
    const filledPrimaries = [...document.querySelectorAll('button, a[role="button"], a')]
      .filter(visible)
      .filter(el => {
        const st = getComputedStyle(el)
        const bg = st.backgroundColor || ''
        if (!primaryRe.test(bg) && !/#266[Dd][Ff]0/i.test(bg)) return false
        // filled (not outline): background not transparent/white
        return !/rgba?\(0,\s*0,\s*0,\s*0\)|transparent/i.test(bg)
      })
    if (filledPrimaries.length > 1) {
      issues.push({
        check: 'multi-primary-blue',
        severity: 'major',
        detail: filledPrimaries.slice(0, 5).map(el => (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)).join(' | '),
      })
    }

    return issues
  }, {
    client,
    viewportId,
    ownerMarkers: OWNER_ONLY_MARKERS,
    primaryBlueRe: { source: PRIMARY_BLUE_RE.source, flags: PRIMARY_BLUE_RE.flags },
    badRu: BAD_RU_COUNT_RES.map(re => ({ source: re.source, flags: re.flags })),
  })
}

export async function runAxe(page) {
  try {
    await page.addScriptTag({ url: AXE_CDN })
    const violations = await page.evaluate(async () => {
      // eslint-disable-next-line no-undef
      const results = await axe.run(document, {
        resultTypes: ['violations'],
        runOnly: ['wcag2a', 'wcag2aa', 'best-practice'],
      })
      return (results.violations || [])
        .filter(v => v.impact === 'serious' || v.impact === 'critical')
        .map(v => ({
          id: v.id,
          impact: v.impact,
          help: v.help,
          nodes: (v.nodes || []).length,
        }))
    })
    return violations.map(v => ({
      check: 'axe',
      severity: v.impact === 'critical' ? 'blocker' : 'major',
      detail: `${v.id}: ${v.help} (${v.nodes} nodes)`,
    }))
  } catch (err) {
    return [{
      check: 'axe',
      severity: 'minor',
      detail: `axe failed to run: ${String(err?.message || err).slice(0, 160)}`,
    }]
  }
}

export function collectorsToIssues(collectors) {
  const issues = []
  for (const msg of collectors.consoleErrors.slice(0, 12)) {
    issues.push({ check: 'console-error', severity: 'major', detail: msg })
  }
  for (const req of collectors.failedRequests.slice(0, 12)) {
    issues.push({
      check: 'failed-request',
      severity: req.status >= 500 ? 'blocker' : 'major',
      detail: `${req.status} ${req.url}`,
    })
  }
  return issues
}
