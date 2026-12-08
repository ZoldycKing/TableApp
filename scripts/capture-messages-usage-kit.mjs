/**
 * Скрины и self-check для /messages + /usage (аудит T-23).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/messages-usage-kit')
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

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `messages-usage-${name}.png`))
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
    await page.addInitScript(() => {
      document.documentElement.setAttribute('data-theme', 'light')
    })
  }
  try {
    await run(page)
  } finally {
    await context.close()
  }
}

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function measure(page, route) {
  return page.evaluate((pathName) => {
    const main = document.querySelector('main')
    const h1 = document.querySelector('h1')
    const natives = [...document.querySelectorAll('select, input[type="checkbox"], input[type="date"], input[type="datetime-local"]')]
      .filter(el => el.offsetParent !== null).length
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"]')]
      .filter(btn => {
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        return btn.scrollHeight > btn.clientHeight + 2 || btn.clientHeight > 48
      })
      .map(btn => btn.textContent?.trim())
    const progress = document.querySelectorAll('[role="progressbar"]').length
    const emptyBox = Boolean(document.querySelector('[class*="emptyBox"]'))
    const emptyState = Boolean(document.querySelector('[class*="empty"], [class*="Empty"]'))
    const tabBar = [...document.querySelectorAll('[data-mobile-tabbar], [class*="tabBar"], nav')].find(el => {
      const style = getComputedStyle(el)
      const box = el.getBoundingClientRect()
      return (style.position === 'fixed' || style.position === 'sticky') && box.bottom >= window.innerHeight - 4 && box.height > 40
    })
    const tabBottom = tabBar ? tabBar.getBoundingClientRect().top : null
    const clipped = main && tabBottom != null
      ? [...main.querySelectorAll('button, a, h1, h2, p')].slice(0, 50).some(el => {
        const r = el.getBoundingClientRect()
        return window.innerWidth < 760 && r.bottom > tabBottom - 4 && r.top < tabBottom && r.height > 0
      })
      : false
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const badDates = [...document.body.innerText.matchAll(/\b\d{1,2}\s+(янв|фев|мар|апр|мая|июн|июл|авг|сен|окт|ноя|дек)/gi)]
    const payActs = [...document.querySelectorAll('[class*="usagePayActs"] [data-size="sm"]')].map(btn => ({
      text: btn.textContent?.trim(),
      width: Math.round(btn.getBoundingClientRect().width),
      nowrap: getComputedStyle(btn).whiteSpace === 'nowrap',
    }))
    const monoHits = [...document.querySelectorAll('[class*="limitUsed"]')].slice(0, 4).map(el => getComputedStyle(el).fontFamily)
    return {
      path: pathName,
      h1: h1?.textContent?.trim() || '',
      natives,
      wraps,
      progress,
      emptyBox,
      emptyState,
      clipped,
      dates: dates.slice(0, 8),
      badDates: badDates.length,
      payActs,
      monoHits,
      theme: document.documentElement.getAttribute('data-theme') || 'light',
      chip: Boolean(document.querySelector('[aria-pressed]')),
      accessToggle: Boolean(document.querySelector('[class*="accessToggle"]')),
    }
  }, route)
}

const browser = await chromium.launch({ headless: true })

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/messages`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Сообщения' }).waitFor()
    const metrics = await measure(page, '/messages')
    report.checks[`messages-${viewport.name}`] = metrics
    if (metrics.natives) fail(`messages-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`messages-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (metrics.progress) fail(`messages-${viewport.name}-progress`, 'progressbars present')
    if (metrics.emptyBox) fail(`messages-${viewport.name}-emptyBox`, 'legacy emptyBox still present')
    if (metrics.badDates) fail(`messages-${viewport.name}-dates`, 'non DD.MM.YYYY dates found')
    if (metrics.clipped) fail(`messages-${viewport.name}-clip`, 'content under tab bar')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `messages-${viewport.name}`)
  })

  await withPage(browser, viewport, 'light', async (page) => {
    await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
    await dismissHelp(page)
    await page.getByRole('heading', { name: 'Тариф и лимиты' }).waitFor()
    const metrics = await measure(page, '/usage')
    report.checks[`usage-${viewport.name}`] = metrics
    if (metrics.natives) fail(`usage-${viewport.name}-native`, `native controls: ${metrics.natives}`)
    if (metrics.wraps.length) fail(`usage-${viewport.name}-wrap`, `wrapped buttons: ${metrics.wraps.join(', ')}`)
    if (metrics.progress) fail(`usage-${viewport.name}-progress`, 'progressbars present')
    if (metrics.badDates) fail(`usage-${viewport.name}-dates`, 'non DD.MM.YYYY dates found')
    if (metrics.clipped) fail(`usage-${viewport.name}-clip`, 'content under tab bar')
    if (viewport.name === '390' || viewport.name === '1440') await shot(page, `usage-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/messages`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  report.checks['messages-dark-1440'] = await measure(page, '/messages')
  await shot(page, 'messages-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  report.checks['usage-dark-1440'] = await measure(page, '/usage')
  await shot(page, 'usage-dark-1440')
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/usage`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await page.evaluate(() => {
    const used = document.querySelector('[class*="limitUsed"]')
    const pct = document.querySelector('[class*="limitPct"]')
    const muted = [...document.querySelectorAll('[class*="limitMuted"]')].map(el => el.textContent?.trim())
    const list = document.querySelector('[class*="limitList"]')
    const listStyle = list ? getComputedStyle(list) : null
    const overview = [...document.querySelectorAll('a,button')].find(el => /К обзору пространства/.test(el.textContent || ''))
    const recount = [...document.querySelectorAll('button')].find(el => el.textContent?.trim() === 'Пересчитать')
    const sub = document.getElementById('subscription-title')
    const pay = [...document.querySelectorAll('[class*="usagePayActs"] [data-size="sm"]')].map(btn => ({
      text: btn.textContent?.trim(),
      width: Math.round(btn.getBoundingClientRect().width),
      nowrap: getComputedStyle(btn).whiteSpace === 'nowrap',
    }))
    const widths = [...new Set(pay.map(p => p.width))]
    const rows = [...document.querySelectorAll('[class*="limitRow"]')].slice(0, 4).map(row => {
      const value = row.querySelector('[class*="limitValue"]')?.getBoundingClientRect()
      const percent = row.querySelector('[class*="limitPct"]')?.getBoundingClientRect()
      return {
        valueRight: value ? Math.round(value.right) : null,
        pctRight: percent ? Math.round(percent.right) : null,
      }
    })
    return {
      mono: used ? /mono|plex mono/i.test(getComputedStyle(used).fontFamily) : false,
      pctMono: pct ? /mono|plex mono/i.test(getComputedStyle(pct).fontFamily) : false,
      tabular: used ? getComputedStyle(used).fontVariantNumeric.includes('tabular') : false,
      muted,
      listCard: Boolean(listStyle && listStyle.borderTopWidth !== '0px'),
      overviewH: overview ? Math.round(overview.getBoundingClientRect().height) : null,
      recountH: recount ? Math.round(recount.getBoundingClientRect().height) : null,
      subTop: sub ? Math.round(sub.getBoundingClientRect().top) : null,
      subVisible: sub ? sub.getBoundingClientRect().bottom > 0 && sub.getBoundingClientRect().top < window.innerHeight : false,
      pay,
      equalPay: pay.length <= 1 || widths.length === 1,
      progress: document.querySelectorAll('[role="progressbar"]').length,
      rows,
    }
  })
  report.checks['usage-1440-detail'] = detail
  if (detail.mono || detail.pctMono) fail('usage-mono', 'limit numbers still use mono font')
  if (!detail.tabular) fail('usage-tabular', 'limit numbers missing tabular-nums')
  if (!detail.listCard) fail('usage-list-card', 'limit list is not a bordered card')
  if (!detail.muted.includes('не влияют на стоимость')) fail('usage-muted', 'users caption missing')
  if (detail.progress) fail('usage-progress-detail', 'progressbars still rendered')
  if (detail.overviewH && detail.recountH && Math.abs(detail.overviewH - detail.recountH) > 2) {
    fail('usage-btn-height', `Пересчитать ${detail.recountH}px vs overview ${detail.overviewH}px`)
  }
  if (detail.subTop != null && detail.subTop < 40) fail('usage-sub-clip', `Подписка too high/clipped: ${detail.subTop}`)
  if (detail.pay.length && !detail.equalPay) fail('usage-pay-equal', `pay button widths differ: ${JSON.stringify(detail.pay)}`)
  if (detail.pay.some(btn => !btn.nowrap)) fail('usage-pay-wrap', 'pay button text wraps')
  const rights = detail.rows.map(r => r.pctRight).filter(Boolean)
  if (rights.length >= 2 && new Set(rights).size > 1) fail('usage-pct-align', `percent column not aligned: ${JSON.stringify(rights)}`)
})

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await page.goto(`${BASE}/messages`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const detail = await page.evaluate(() => {
    const emptyCard = document.querySelector('[class*="inboxEmptyCard"]')
    const empty = emptyCard || document.querySelector('[class*="empty"]')
    const toolbar = document.querySelector('[class*="inboxToolbar"]')
    const chip = document.querySelector('[aria-pressed]')
    const access = document.querySelector('[class*="accessToggle"], [class*="accessSection"]')
    const nativeCheckbox = document.querySelector('input[type="checkbox"]')
    const emptyBox = emptyCard?.getBoundingClientRect()
    const emptyInner = emptyCard?.querySelector('[class*="empty"]')?.getBoundingClientRect()
    return {
      hasEmptyOrList: Boolean(empty || document.querySelector('[class*="inboxThread"], [class*="panelList"]')),
      emptyCard: Boolean(emptyCard),
      toolbar: Boolean(toolbar),
      listTitle: toolbar?.querySelector('h2')?.textContent?.trim() || '',
      chipLabel: chip?.textContent?.trim() || '',
      accessLabel: access?.textContent?.trim()?.slice(0, 80) || '',
      nativeCheckbox: Boolean(nativeCheckbox),
      h1: document.querySelector('h1')?.textContent?.trim() || '',
      emptyCentered: Boolean(
        emptyBox && emptyInner
        && Math.abs((emptyInner.left + emptyInner.right) / 2 - (emptyBox.left + emptyBox.right) / 2) < 24
      ),
    }
  })
  report.checks['messages-1440-detail'] = detail
  if (!detail.hasEmptyOrList) fail('messages-empty', 'neither EmptyState nor thread list present')
  if (!detail.emptyCard) fail('messages-empty-card', 'EmptyState not in list card frame')
  if (!detail.toolbar || detail.listTitle !== 'Диалоги') fail('messages-toolbar', `toolbar/title: ${detail.listTitle}`)
  if (!detail.emptyCentered) fail('messages-empty-center', 'EmptyState not centered in card')
  if (detail.chipLabel !== 'Только непрочитанные') fail('messages-chip', `chip label: ${detail.chipLabel}`)
  if (detail.nativeCheckbox) fail('messages-native-checkbox', 'native checkbox still used in access panel')
  if (detail.h1 !== 'Сообщения') fail('messages-h1', detail.h1)
  if (!/Кто отвечает на общие вопросы/.test(detail.accessLabel)) fail('messages-access', detail.accessLabel)
})

await withPage(browser, VIEWPORTS.find(v => v.name === '390'), 'light', async (page) => {
  await page.goto(`${BASE}/messages`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const mobile = await page.evaluate(() => {
    const main = document.querySelector('main')
    const tabBar = document.querySelector('[data-mobile-tabbar], nav[aria-label="Разделы"], [class*="tabBar"]')
    const tabTop = tabBar ? tabBar.getBoundingClientRect().top : window.innerHeight
    const last = main ? [...main.querySelectorAll('h1, p, button')].at(-1) : null
    const lastBottom = last ? last.getBoundingClientRect().bottom : 0
    return {
      lastBottom: Math.round(lastBottom),
      tabTop: Math.round(tabTop),
      overlap: lastBottom > tabTop - 2,
    }
  })
  report.checks['messages-390-tab'] = mobile
  if (mobile.overlap) fail('messages-390-tab', `content overlaps tab bar: ${JSON.stringify(mobile)}`)
})

await browser.close()

report.ok = report.failures.length === 0
await writeFile(path.join(OUT, 'self-check.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(ART, 'messages-usage-self-check.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify({ ok: report.ok, shots: report.shots.length, failures: report.failures }, null, 2))
if (!report.ok) process.exit(1)
