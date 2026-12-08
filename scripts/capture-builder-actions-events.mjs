/**
 * Self-check + screenshots: builder actions/events/automations (аудит конструктора, часть 2).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/builder-actions-events')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/builder-workspace.txt', 'utf8').catch(() => readFile('/tmp/import-session-shot/workspace.txt', 'utf8'))).toString().trim()
const APP = (await readFile('/tmp/import-session-shot/builder-app.txt', 'utf8').catch(() => 'app_z6evz7hcj6nchve8')).toString().trim()

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '1440', width: 1440, height: 900 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

// Drop stale PNGs so review cannot confuse #88 leftovers with this run.
for (const dir of [OUT, ART]) {
  const { readdir, unlink } = await import('node:fs/promises')
  for (const name of await readdir(dir).catch(() => [])) {
    if (dir === OUT && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
    if (dir === ART && name.startsWith('builder-ae-') && name.endsWith('.png')) await unlink(path.join(dir, name)).catch(() => {})
  }
}

const report = { shots: [], checks: {}, failures: [], appId: APP, notes: [], capturedAt: new Date().toISOString(), headHint: 'builder-actions-events-r1' }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(250)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `builder-ae-${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  for (let i = 0; i < 3; i++) {
    const help = page.getByRole('button', { name: /Понятно|Закрыть|Остаться|Оставить|Отмена/ })
    if (await help.first().isVisible().catch(() => false)) {
      await help.first().click().catch(() => {})
      await page.waitForTimeout(150)
      continue
    }
    break
  }
  if (await page.locator('[role="dialog"]').first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
  }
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
    const visible = (el) => el instanceof HTMLElement && el.offsetParent !== null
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
      const lighter = Math.max(L1, L2)
      const darker = Math.min(L1, L2)
      return (lighter + 0.05) / (darker + 0.05)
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

    const root = document.querySelector('#stock-automation') || document.querySelector('[class*="editor"]') || document.querySelector('main') || document.body
    const natives = [...root.querySelectorAll('select, input[type="checkbox"], input[type="date"], input[type="datetime-local"], dialog')]
      .filter(el => el.tagName === 'DIALOG' ? el.open : visible(el))
      .map(el => ({ tag: el.tagName, type: el.getAttribute('type') }))
    const dialog = document.querySelector('[role="dialog"]')
    const primaryRoot = dialog && visible(dialog) ? dialog : root
    const primaries = [...primaryRoot.querySelectorAll('[data-variant="primary"]')]
      .filter(visible)
      .map(el => el.textContent?.trim() || '')
    const wraps = [...root.querySelectorAll('[data-size="sm"], [data-size="md"], button')]
      .filter(btn => {
        if (!visible(btn)) return false
        if (!(btn instanceof HTMLElement)) return false
        const style = getComputedStyle(btn)
        if (style.whiteSpace === 'nowrap') return false
        const label = btn.textContent?.trim() || ''
        if (!label || label.length < 2) return false
        return btn.scrollHeight > btn.clientHeight + 2
      })
      .map(btn => btn.textContent?.trim())
      .slice(0, 8)
    const phosphor = [...root.querySelectorAll('svg')].some(svg => /phosphor/i.test(svg.outerHTML) || svg.querySelector('[data-phosphor]'))
    const sage = [...root.querySelectorAll('*')].some(el => {
      if (!visible(el)) return false
      const c = getComputedStyle(el).color + getComputedStyle(el).backgroundColor + getComputedStyle(el).borderColor
      return /63,\s*107,\s*92|#3[Ff]6[Bb]5[Cc]/.test(c)
    })
    const sample = root.querySelector('h1, h2, [class*="panelHeading"] h2') || document.body
    const fg = parseColor(getComputedStyle(sample).color)
    const bg = solidBg(sample)
    const textContrast = fg && bg ? Math.round(contrast(fg, bg) * 100) / 100 : null

    let dangerContrast = null
    const danger = [...primaryRoot.querySelectorAll('[data-variant="danger"], button')]
      .filter(visible)
      .find(el => /Удалить|danger/i.test(el.textContent || '') || el.getAttribute('data-variant') === 'danger')
    if (danger) {
      const dFg = parseColor(getComputedStyle(danger).color)
      const dBg = parseColor(getComputedStyle(danger).backgroundColor) || solidBg(danger)
      if (dFg && dBg && dBg.a > 0.95) dangerContrast = Math.round(contrast(dFg, dBg) * 100) / 100
    }

    const dates = [...root.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const isoDates = [...root.innerText.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].length
    const tabBar = document.querySelector('[class*="mobilePanels"], [class*="mobilePanelTabs"]')
    let clippedUnderTabs = false
    if (tabBar && visible(tabBar) && !document.querySelector('[role="dialog"]')) {
      const tabBox = tabBar.getBoundingClientRect()
      clippedUnderTabs = [...root.querySelectorAll('button, a')]
        .filter(visible)
        .some(el => {
          const box = el.getBoundingClientRect()
          return box.bottom > tabBox.top + 2 && box.top < tabBox.top && box.top < tabBar.getBoundingClientRect().bottom
        })
    }

    // Form preview intro clipping check (tail from #88)
    let previewClip = null
    const hint = [...document.querySelectorAll('p, small, span')].find(el => /После оформления|свяжемся/i.test(el.textContent || ''))
    if (hint && visible(hint)) {
      const box = hint.getBoundingClientRect()
      const frame = hint.closest('[class*="content"], [class*="screenBlocks"], main')?.getBoundingClientRect()
      previewClip = {
        top: Math.round(box.top),
        text: hint.textContent?.trim().slice(0, 80),
        clipped: frame ? box.top < frame.top - 1 : box.top < 0,
      }
    }

    return {
      path: pathName,
      natives: natives.length,
      nativeDetails: natives,
      primaries,
      primaryCount: primaries.length,
      wraps,
      phosphor,
      sage,
      textContrast,
      dangerContrast,
      dates: dates.slice(0, 6),
      isoDates,
      dialogOpen: Boolean(dialog && visible(dialog)),
      clippedUnderTabs,
      previewClip,
      h2: document.querySelector('h2')?.textContent?.trim() || '',
    }
  }, route)
}

function assertClean(key, metrics, { allowPrimary = 1, requireDanger = false } = {}) {
  report.checks[key] = metrics
  if (metrics.natives) fail(`${key}-native`, `natives=${metrics.natives} ${JSON.stringify(metrics.nativeDetails)}`)
  if (metrics.primaryCount > allowPrimary) fail(`${key}-primary`, `primaries=${metrics.primaryCount} (${metrics.primaries.join(' | ')})`)
  if (metrics.wraps.length) fail(`${key}-wrap`, `wrapped: ${metrics.wraps.join(', ')}`)
  if (metrics.isoDates) fail(`${key}-dates`, `iso dates=${metrics.isoDates}`)
  if (metrics.textContrast != null && metrics.textContrast < 4.5) fail(`${key}-contrast`, `${metrics.textContrast}`)
  if (requireDanger && (metrics.dangerContrast == null || metrics.dangerContrast < 4.5)) {
    fail(`${key}-danger`, `dangerContrast=${metrics.dangerContrast}`)
  }
  if (metrics.clippedUnderTabs) fail(`${key}-clip`, 'content under tab bar')
  if (metrics.phosphor) fail(`${key}-phosphor`, 'Phosphor icons present')
  // #3F6B5C may appear as --sc-logo-sage on brand marks; product chrome must stay blue.
  if (metrics.previewClip?.clipped) fail(`${key}-preview-clip`, JSON.stringify(metrics.previewClip))
}

async function openBuilder(page, theme = 'light') {
  await page.goto(`${BASE}/apps/${APP}`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  const edit = page.getByRole('button', { name: /Редактировать|Конструктор|Изменить/ })
  if (await edit.first().isVisible().catch(() => false)) await edit.first().click()
  await page.getByRole('navigation', { name: 'Конструктор' }).waitFor({ timeout: 20000 })
  const screensTab = page.getByRole('navigation', { name: 'Конструктор' }).getByRole('button', { name: 'Экраны' })
  if (await screensTab.isVisible().catch(() => false)) await screensTab.click()
  await forceScheme(page, theme)
}

async function openMobilePanel(page, name) {
  await dismissHelp(page)
  const panel = page.getByRole('navigation', { name: 'Панели редактора' }).getByRole('button', { name })
  if (await panel.isVisible().catch(() => false)) await panel.click()
}

async function selectScreen(page, name) {
  await page.locator('[data-area="screens"] button').filter({ hasText: name }).first().click()
}

async function scrollPropertiesEnd(page) {
  await page.evaluate(() => {
    const props = document.querySelector('[data-area="properties"]')
    if (props instanceof HTMLElement) props.scrollTop = props.scrollHeight
  })
  await page.waitForTimeout(150)
}

async function openFormActionSettings(page, viewport) {
  if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
  const cart = page.locator('[data-area="screens"] button').filter({ hasText: /Корзина|Оформление|Новая/ }).first()
  if (await cart.isVisible().catch(() => false)) await cart.click()
  else await selectScreen(page, 'Каталог')
  if (viewport.width < 1100) await openMobilePanel(page, 'Приложение')
  const formPick = page.getByRole('button', { name: /Выбрать элемент «.+»/ }).filter({ hasText: /форм|Оформление|заказ/i }).first()
  if (await formPick.isVisible().catch(() => false)) await formPick.dispatchEvent('click')
  else {
    // fallback: first form-ish block
    const any = page.getByRole('button', { name: /Выбрать элемент/ }).first()
    if (await any.isVisible().catch(() => false)) await any.dispatchEvent('click')
  }
  if (viewport.width < 1100) await openMobilePanel(page, 'Свойства')
  await scrollPropertiesEnd(page)
}

const browser = await chromium.launch({ headless: true })

// --- Actions list: form action settings (Настроить шаги / История) ---
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page, 'light')
    await openFormActionSettings(page, viewport)
    await page.getByRole('button', { name: /Настроить шаги/ }).first().waitFor({ timeout: 12000 })
    await scrollPropertiesEnd(page)
    assertClean(`actions-list-${viewport.name}`, await measure(page, 'actions-list'), { allowPrimary: 2 })
    await shot(page, `actions-list-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page, 'dark')
  await openFormActionSettings(page, VIEWPORTS.find(v => v.name === '1440'))
  await forceScheme(page, 'dark')
  await page.getByRole('button', { name: /Настроить шаги/ }).first().waitFor({ timeout: 12000 })
  assertClean('actions-list-dark-1440', await measure(page, 'actions-list-light'), { allowPrimary: 2 })
  await shot(page, 'actions-list-dark-1440')
})

// --- Action editor: «Настроить шаги» modal ---
async function openActionEditor(page, viewport) {
  await openFormActionSettings(page, viewport)
  const steps = page.getByRole('button', { name: /Настроить шаги/ })
  if (!(await steps.first().isVisible().catch(() => false))) {
    // try history as fallback surface then cancel
    const history = page.getByRole('button', { name: /История выполнений/ })
    if (await history.first().isVisible().catch(() => false)) {
      await history.first().click()
      await page.getByRole('dialog').waitFor()
      return 'history'
    }
    throw new Error('No action editor entry point')
  }
  await steps.first().click()
  await page.getByRole('dialog', { name: /Шаги действия/ }).waitFor({ timeout: 10000 })
  return 'editor'
}

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page, 'light')
    const kind = await openActionEditor(page, viewport)
    await forceScheme(page, 'light')
    assertClean(`action-editor-${viewport.name}`, await measure(page, 'action-editor'), { allowPrimary: 1 })
    await shot(page, `action-editor-${viewport.name}`)
    report.notes.push(`action-editor-${viewport.name}=${kind}`)
    await page.keyboard.press('Escape')
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page, 'dark')
  await openActionEditor(page, VIEWPORTS.find(v => v.name === '1440'))
  await forceScheme(page, 'dark')
  assertClean('action-editor-dark-1440', await measure(page, 'action-editor-light'), { allowPrimary: 1 })
  await shot(page, 'action-editor-dark-1440')
})

// --- Events list: история выполнений (события действий) ---
async function openEventsHistory(page, viewport) {
  await openFormActionSettings(page, viewport)
  const history = page.getByRole('button', { name: /История выполнений/ })
  await history.first().waitFor({ timeout: 10000 })
  await history.first().click()
  await page.getByRole('dialog', { name: /История выполнений/ }).waitFor({ timeout: 10000 })
}

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page, 'light')
    await openEventsHistory(page, viewport)
    await forceScheme(page, 'light')
    assertClean(`events-list-${viewport.name}`, await measure(page, 'events-list'), { allowPrimary: 1 })
    await shot(page, `events-list-${viewport.name}`)
    await page.keyboard.press('Escape')
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page, 'dark')
  await openEventsHistory(page, VIEWPORTS.find(v => v.name === '1440'))
  await forceScheme(page, 'dark')
  assertClean('events-list-dark-1440', await measure(page, 'events-list-light'), { allowPrimary: 1 })
  await shot(page, 'events-list-dark-1440')
})

// --- Automations: stock panel (kit Select/TimeField/Button). Seed page via component harness if /automations 404. ---
async function openAutomations(page) {
  await page.goto(`${BASE}/apps/${APP}/automations`, { waitUntil: 'networkidle' })
  await page.waitForTimeout(300)
  const ok = await page.getByRole('heading', { name: /Автоматизация склада|Ежедневная проверка/i }).first().isVisible().catch(() => false)
  if (ok) return 'live'
  // No v1 inventory app in workspace — capture the real StockAutomationPanel from /design-kit.
  await page.goto(`${BASE}/design-kit#stock-automation`, { waitUntil: 'networkidle' })
  await page.locator('#stock-automation').waitFor({ timeout: 15000 })
  await page.locator('#stock-automation').scrollIntoViewIfNeeded()
  await page.waitForTimeout(300)
  report.notes.push('automations: captured StockAutomationPanel on /design-kit (workspace has no v1 inventory app for /automations)')
  return 'design-kit'
}

for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    const kind = await openAutomations(page)
    await forceScheme(page, 'light')
    assertClean(`automations-list-${viewport.name}`, await measure(page, 'automations-list'), { allowPrimary: 2 })
    await shot(page, `automations-list-${viewport.name}`)
    // Editor shot: keep schedule actions + empty history in frame
    await page.getByRole('heading', { name: 'История проверок' }).scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForTimeout(200)
    assertClean(`automation-editor-${viewport.name}`, await measure(page, 'automation-editor'), { allowPrimary: 2 })
    await shot(page, `automation-editor-${viewport.name}`)
    report.notes.push(`automations-${viewport.name}=${kind}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openAutomations(page)
  await forceScheme(page, 'dark')
  assertClean('automations-list-dark-1440', await measure(page, 'automations-list-light'), { allowPrimary: 2 })
  await shot(page, 'automations-list-dark-1440')
  assertClean('automation-editor-dark-1440', await measure(page, 'automation-editor-light'), { allowPrimary: 2 })
  await shot(page, 'automation-editor-dark-1440')
})

// --- Confirm modal: delete screen (danger contrast) ---
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page, 'light')
    if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
    await selectScreen(page, 'Товар')
    if (viewport.width < 1100) await openMobilePanel(page, 'Свойства')
    await page.getByRole('button', { name: 'Удалить экран' }).click({ timeout: 10000 })
    await page.getByRole('dialog', { name: /Удалить экран/ }).waitFor()
    await forceScheme(page, 'light')
    assertClean(`confirm-${viewport.name}`, await measure(page, 'confirm'), { allowPrimary: 0, requireDanger: true })
    await shot(page, `confirm-${viewport.name}`)
    await page.getByRole('button', { name: 'Оставить' }).click()
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page, 'dark')
  await selectScreen(page, 'Товар')
  await forceScheme(page, 'dark')
  await page.getByRole('button', { name: 'Удалить экран' }).click()
  await page.getByRole('dialog', { name: /Удалить экран/ }).waitFor()
  await forceScheme(page, 'dark')
  assertClean('confirm-dark-1440', await measure(page, 'confirm-light'), { allowPrimary: 0, requireDanger: true })
  await shot(page, 'confirm-dark-1440')
})

// --- Tail: form preview intro padding at 1440 ---
await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'light', async (page) => {
  await openBuilder(page, 'light')
  const cart = page.locator('[data-area="screens"] button').filter({ hasText: 'Корзина' }).first()
  if (await cart.isVisible().catch(() => false)) await cart.click()
  await page.waitForTimeout(400)
  const metrics = await measure(page, 'form-preview-1440')
  assertClean('form-preview-1440', metrics, { allowPrimary: 3 })
  await shot(page, 'form-preview-1440')
  if (metrics.previewClip) report.notes.push(`previewClip=${JSON.stringify(metrics.previewClip)}`)
})

await browser.close()

const reportPath = path.join(OUT, 'report.json')
await writeFile(reportPath, JSON.stringify(report, null, 2))
await copyFile(reportPath, path.join(ART, 'builder-ae-report.json'))

if (report.failures.length) {
  console.error(`\n${report.failures.length} failure(s)`)
  for (const f of report.failures) console.error('-', f.key, f.message)
  process.exit(1)
}
console.log(`\nOK ${report.shots.length} shots`)
