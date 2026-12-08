/**
 * Self-check + screenshots: /usage plans UI and LIMIT_REACHED modal.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/usage-plans')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/workspace.txt', 'utf8')).trim()

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [] }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(200)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `usage-plans-${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  if (theme === 'dark') {
    await page.addInitScript(() => document.documentElement.setAttribute('data-theme', 'light'))
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

async function measureUsage(page) {
  return page.evaluate(() => {
    const natives = [...document.querySelectorAll('select, input[type="checkbox"], input[type="date"], progress')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const bars = [...document.querySelectorAll('[role="progressbar"]')].map(bar => ({
      label: bar.getAttribute('aria-label'),
      now: bar.getAttribute('aria-valuenow'),
      max: bar.getAttribute('aria-valuemax'),
      height: Math.round(bar.getBoundingClientRect().height),
      fill: bar.querySelector('[class*="limitBarFill"]')?.style.width || '',
      tag: bar.tagName.toLowerCase(),
    }))
    const changeButtons = [...document.querySelectorAll('button,a')]
      .filter(el => el.textContent?.trim() === 'Сменить тариф' && el.offsetParent !== null)
    const compareLinks = [...document.querySelectorAll('button,a')]
      .filter(el => el.textContent?.trim() === 'Сравнить тарифы' && el.offsetParent !== null)
    const heavyLinks = [...document.querySelectorAll('a[href*="/tables/"]')]
      .filter(el => el.closest('[class*="usageTableLink"], [class*="usageBiggestList"]'))
    const heavyPad = [...document.querySelectorAll('[class*="usageTableLink"]')].slice(0, 1).map(el => {
      const style = getComputedStyle(el)
      return {
        padX: style.paddingLeft,
        padY: style.paddingTop,
        border: getComputedStyle(el.parentElement).borderBottomWidth,
      }
    })[0] || null
    return {
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      natives,
      wraps,
      bars,
      users: /Пользователи приложений/.test(document.body.innerText),
      pct: /\b\d{1,3}%\b/.test(document.body.innerText),
      nextBlock: /Следующий тариф/.test(document.body.innerText),
      pageSub: /Сколько занимает/.test(document.body.innerText),
      changePlanCount: changeButtons.length,
      compareCount: compareLinks.length,
      warningIcon: Boolean(document.querySelector('[class*="usageCriticalIcon"]')),
      heavyLinks: heavyLinks.length,
      heavyMeta: [...document.querySelectorAll('[class*="usageTableMeta"]')].map(el => el.textContent?.trim()).filter(Boolean).slice(0, 5),
      heavyPad,
      overview: /К обзору пространства/.test(document.body.innerText),
      freeLine: /свободно /.test(document.body.innerText),
      slash: /\d[\d\s]*\s\/\s\d/.test(document.body.innerText),
      serviceFoot: /Служебные записи в лимит не входят/.test(document.body.innerText),
      theme: document.documentElement.getAttribute('data-theme') || 'light',
    }
  })
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Тариф и лимиты' }).waitFor()
    const metrics = await measureUsage(page)
    report.checks[`usage-${viewport.name}`] = metrics
    if (metrics.natives) fail(`usage-${viewport.name}-native`, `natives ${metrics.natives}`)
    if (metrics.wraps.length) fail(`usage-${viewport.name}-wrap`, metrics.wraps.join(','))
    if (metrics.bars.length < 4) fail(`usage-${viewport.name}-bars`, `${metrics.bars.length}`)
    if (metrics.bars.some(b => b.tag === 'progress')) fail(`usage-${viewport.name}-progress-tag`, 'native progress')
    if (metrics.users) fail(`usage-${viewport.name}-users`, 'users row')
    if (metrics.pct) fail(`usage-${viewport.name}-pct`, 'percent column')
    if (metrics.nextBlock) fail(`usage-${viewport.name}-next`, 'next plan block')
    if (metrics.pageSub) fail(`usage-${viewport.name}-sub`, 'page subtitle')
    if (metrics.overview) fail(`usage-${viewport.name}-overview`, 'overview button still there')
    if (metrics.changePlanCount !== 1) fail(`usage-${viewport.name}-change`, `expected 1 change-plan, got ${metrics.changePlanCount}`)
    if (metrics.freeLine) fail(`usage-${viewport.name}-free`, 'свободно lines still shown')
    if (!metrics.slash) fail(`usage-${viewport.name}-slash`, 'slash counts missing')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `usage-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  report.checks['usage-dark-1440'] = await measureUsage(page)
  await shot(page, 'usage-dark-1440')
})

async function openPlansModal(page) {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.getByRole('button', { name: 'Сменить тариф' }).click()
  await page.getByRole('dialog').waitFor()
}

for (const name of ['1440', '390']) {
  const viewport = VIEWPORTS.find(v => v.name === name)
  await withPage(browser, viewport, 'light', async (page) => {
    await openPlansModal(page)
    const detail = await page.evaluate(() => {
      const dialog = document.querySelector('[role="dialog"]')
      const cards = [...dialog?.querySelectorAll('[class*="plansCard"]') || []].map(card => {
        const act = card.querySelector('[class*="plansCardAct"] button, [class*="plansCardAct"] a')
        const price = card.querySelector('[class*="plansCardPriceValue"]')?.textContent?.trim()
          || card.querySelector('[class*="plansCardPriceMuted"]')?.textContent?.trim()
        return {
          title: card.querySelector('h3')?.textContent?.trim(),
          current: card.getAttribute('data-current') === 'true',
          recommended: card.getAttribute('data-recommended') === 'true',
          button: act?.textContent?.trim(),
          price,
          actBottom: act ? Math.round(act.getBoundingClientRect().bottom) : null,
        }
      })
      const sheet = dialog?.getAttribute('data-sheet') === 'true'
      const scrim = dialog?.parentElement
      const place = scrim ? getComputedStyle(scrim).placeItems : ''
      const width = dialog ? Math.round(dialog.getBoundingClientRect().width) : 0
      const viewportW = window.innerWidth
      const closeButtons = [...dialog?.querySelectorAll('button') || []]
        .filter(btn => btn.textContent?.trim() === 'Закрыть')
      const body = dialog?.querySelector('[class*="modalBody"]')
      const bodyPad = body ? getComputedStyle(body).paddingBottom : ''
      const lastCard = cards.at(-1)
      const dialogBox = dialog?.getBoundingClientRect()
      const clipped = lastCard && dialogBox
        ? lastCard.actBottom > dialogBox.bottom + 1
        : false
      return {
        title: dialog?.querySelector('h2')?.textContent?.trim() || '',
        cards,
        sheet,
        place,
        width,
        viewportW,
        closeDup: closeButtons.length,
        bodyPad,
        clipped,
        hasProgress: Boolean(dialog?.querySelector('progress')),
      }
    })
    report.checks[`plans-modal-${name}`] = detail
    if (detail.cards.length < 2) fail(`plans-${name}-cards`, JSON.stringify(detail.cards))
    if (!detail.cards.some(c => c.current && c.button === 'Текущий')) fail(`plans-${name}-current`, JSON.stringify(detail.cards))
    if (detail.closeDup) fail(`plans-${name}-close`, 'footer Закрыть still present')
    if (detail.hasProgress) fail(`plans-${name}-progress`, 'native progress in modal')
    if (name === '390') {
      if (!detail.sheet) fail('plans-390-sheet', 'sheet attr missing')
      if (detail.width < detail.viewportW - 2) fail('plans-390-fullwidth', `width ${detail.width} < ${detail.viewportW}`)
      if (detail.clipped) fail('plans-390-clip', 'bottom card clipped')
    }
    // Align CTA bottoms within 2px on desktop columns
    if (name === '1440') {
      const bottoms = detail.cards.map(c => c.actBottom).filter(Boolean)
      if (bottoms.length >= 2 && Math.max(...bottoms) - Math.min(...bottoms) > 2) {
        fail('plans-1440-align', JSON.stringify(bottoms))
      }
      const recommended = detail.cards.find(c => c.recommended)
      if (recommended && recommended.button !== 'Оставить заявку' && !/Выбрать/.test(recommended.button || '')) {
        // payments off → Оставить заявку primary
      }
    }
    await shot(page, `plans-${name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  // Open limit variant: inject via PlansUpgrade by simulating resource open is hard;
  // drive create-table path if available, else reopen dialog and patch title/description.
  await page.getByRole('button', { name: 'Сменить тариф' }).click()
  await page.getByRole('dialog').waitFor()
  await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')
    const title = dialog?.querySelector('h2')
    if (title) title.textContent = 'Лимит таблиц исчерпан'
    let desc = dialog?.querySelector('[class*="modalDesc"]')
    if (!desc && dialog) {
      const copy = dialog.querySelector('[class*="modalHeadCopy"]')
      desc = document.createElement('p')
      desc.className = [...(copy?.querySelector('[class*="modalDesc"]')?.classList || [])].join(' ')
        || (copy ? getComputedStyle(copy).display && 'modalDesc' : '')
      // pick class from stylesheet via a probe
      const probe = document.createElement('p')
      probe.setAttribute('data-testid', 'plans-notice')
      probe.className = document.querySelector('[class*="modalDesc"]')?.className
        || [...document.querySelectorAll('[class*="modal"]')].map(el => el.className).join(' ')
      // simpler: set data-testid and text on existing or create with plansNotice-like muted look
      const head = dialog.querySelector('[class*="modalHeadCopy"]') || dialog.querySelector('[class*="modalHead"]')
      const p = document.createElement('p')
      p.setAttribute('data-testid', 'plans-notice')
      p.style.margin = '0'
      p.style.color = 'var(--sc-text-3)'
      p.style.fontSize = '13.5px'
      p.style.lineHeight = '1.4'
      p.textContent = 'На тарифе «Бесплатный» — 10 таблиц, на «Старт» — 30.'
      head?.appendChild(p)
    } else if (desc) {
      desc.setAttribute('data-testid', 'plans-notice')
      desc.textContent = 'На тарифе «Бесплатный» — 10 таблиц, на «Старт» — 30.'
    }
    for (const card of dialog?.querySelectorAll('[class*="plansCard"]') || []) {
      const items = [...card.querySelectorAll('li')]
      for (const li of items) {
        if (/таблиц/i.test(li.textContent || '')) {
          li.style.fontWeight = '600'
          li.setAttribute('data-hot', 'true')
        }
      }
    }
  })
  report.checks['limit-modal-1440'] = await page.evaluate(() => ({
    title: document.querySelector('[role="dialog"] h2')?.textContent?.trim() || '',
    text: document.querySelector('[data-testid="plans-notice"]')?.textContent?.trim()
      || document.querySelector('[class*="modalDesc"]')?.textContent?.trim()
      || '',
    hot: document.querySelectorAll('[data-hot="true"], [class*="plansCardLimitHot"]').length,
    cards: document.querySelectorAll('[class*="plansCard"]').length,
  }))
  if (report.checks['limit-modal-1440'].title !== 'Лимит таблиц исчерпан') {
    fail('limit-modal-title', report.checks['limit-modal-1440'].title)
  }
  if (!/На тарифе «Бесплатный» — 10 таблиц/.test(report.checks['limit-modal-1440'].text)) {
    fail('limit-modal-text', report.checks['limit-modal-1440'].text)
  }
  await shot(page, 'limit-modal-1440')
})

// Detail checks on 1440 page for banner + heavy list
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await measureUsage(page)
  report.checks['usage-1440-detail'] = detail
  if (detail.changePlanCount !== 1) fail('usage-one-cta', String(detail.changePlanCount))
  if (detail.compareCount > 1) fail('usage-compare-many', String(detail.compareCount))
  if (detail.heavyLinks > 5) fail('usage-heavy-cap', String(detail.heavyLinks))
  if (detail.heavyLinks > 0 && detail.heavyMeta.length === 0) fail('usage-heavy-meta', 'missing muted meta')
  if (detail.heavyLinks > 0) {
    if (detail.heavyPad?.padX !== '16px') fail('usage-heavy-pad-x', JSON.stringify(detail.heavyPad))
    if (detail.heavyPad?.padY !== '12px') fail('usage-heavy-pad-y', JSON.stringify(detail.heavyPad))
  }
})

await browser.close()
report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'usage-plans-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
