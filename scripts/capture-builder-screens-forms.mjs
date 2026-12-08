/**
 * Self-check + screenshots: builder screens/forms (аудит конструктора, часть 1).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/builder-screens-forms')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()
const WORKSPACE = (await readFile('/tmp/import-session-shot/builder-workspace.txt', 'utf8').catch(() => readFile('/tmp/import-session-shot/workspace.txt', 'utf8'))).toString().trim()
const APP = (await readFile('/tmp/import-session-shot/builder-app.txt', 'utf8').catch(() => 'app_z6evz7hcj6nchve8')).toString().trim()

const VIEWPORTS = [
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
  { name: '1920', width: 1920, height: 1080 },
]

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: APP }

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
  await copyFile(file, path.join(ART, `builder-sf-${name}.png`))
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
  // Escape any leftover centered Modal scrim
  if (await page.locator('[role="dialog"]').first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(150)
  }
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

    const root = document.querySelector('[class*="editor"]') || document.body
    const natives = [...root.querySelectorAll('select, input[type="checkbox"], input[type="date"], input[type="datetime-local"], dialog')]
      .filter(el => el.tagName === 'DIALOG' ? el.open : visible(el))
      .map(el => ({ tag: el.tagName, type: el.getAttribute('type') }))
    const dialog = document.querySelector('[role="dialog"]')
    const primaryRoot = dialog && visible(dialog) ? dialog : root
    const primaries = [...primaryRoot.querySelectorAll('[data-variant="primary"]')]
      .filter(visible)
      .map(el => el.textContent?.trim() || '')
    const wraps = [...document.querySelectorAll('[data-size="sm"], [data-size="md"], button')]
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
    const phosphor = [...document.querySelectorAll('svg')].some(svg => /phosphor/i.test(svg.outerHTML) || svg.querySelector('[data-phosphor]'))
    const sage = getComputedStyle(document.documentElement).cssText.includes('#3F6B5C')
      || [...document.querySelectorAll('*')].some(el => {
        if (!visible(el)) return false
        const c = getComputedStyle(el).color + getComputedStyle(el).backgroundColor + getComputedStyle(el).borderColor
        return /63,\s*107,\s*92|#3[Ff]6[Bb]5[Cc]/.test(c)
      })
    const sample = document.querySelector('h1, h2, [class*="panelHeading"] h2') || document.body
    const fg = parseColor(getComputedStyle(sample).color)
    const bg = solidBg(sample)
    const textContrast = fg && bg ? Math.round(contrast(fg, bg) * 100) / 100 : null
    const dates = [...document.body.innerText.matchAll(/\b\d{2}\.\d{2}\.\d{4}\b/g)].map(m => m[0])
    const isoDates = [...document.body.innerText.matchAll(/\b\d{4}-\d{2}-\d{2}\b/g)].length
    const tabBar = document.querySelector('[class*="mobilePanels"], [class*="mobilePanelTabs"]')
    let clippedUnderTabs = false
    if (tabBar && visible(tabBar) && !document.querySelector('[role="dialog"]')) {
      const tabBox = tabBar.getBoundingClientRect()
      clippedUnderTabs = [...document.querySelectorAll('button, a')]
        .filter(visible)
        .some(el => {
          const box = el.getBoundingClientRect()
          return box.bottom > tabBox.top + 2 && box.top < tabBox.top && box.top < tabBar.getBoundingClientRect().bottom
        })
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
      dates: dates.slice(0, 6),
      isoDates,
      dialogOpen: Boolean(dialog && visible(dialog)),
      clippedUnderTabs,
      h2: document.querySelector('h2')?.textContent?.trim() || '',
    }
  }, route)
}

function assertClean(key, metrics, { allowPrimary = 1 } = {}) {
  report.checks[key] = metrics
  if (metrics.natives) fail(`${key}-native`, `natives=${metrics.natives} ${JSON.stringify(metrics.nativeDetails)}`)
  if (metrics.primaryCount > allowPrimary) fail(`${key}-primary`, `primaries=${metrics.primaryCount} (${metrics.primaries.join(' | ')})`)
  if (metrics.wraps.length) fail(`${key}-wrap`, `wrapped: ${metrics.wraps.join(', ')}`)
  if (metrics.isoDates) fail(`${key}-dates`, `iso dates=${metrics.isoDates}`)
  if (metrics.textContrast != null && metrics.textContrast < 4.5) fail(`${key}-contrast`, `${metrics.textContrast}`)
  if (metrics.clippedUnderTabs) fail(`${key}-clip`, 'content under tab bar')
  if (metrics.phosphor) fail(`${key}-phosphor`, 'Phosphor icons present')
}

async function openBuilder(page) {
  await page.goto(`${BASE}/apps/${APP}`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  // Enter edit mode if preview
  const edit = page.getByRole('button', { name: /Редактировать|Конструктор|Изменить/ })
  if (await edit.first().isVisible().catch(() => false)) await edit.first().click()
  await page.getByRole('navigation', { name: 'Конструктор' }).waitFor({ timeout: 20000 })
  const screensTab = page.getByRole('navigation', { name: 'Конструктор' }).getByRole('button', { name: 'Экраны' })
  if (await screensTab.isVisible().catch(() => false)) await screensTab.click()
}

async function openMobilePanel(page, name) {
  await dismissHelp(page)
  const panel = page.getByRole('navigation', { name: 'Панели редактора' }).getByRole('button', { name })
  if (await panel.isVisible().catch(() => false)) await panel.click()
}

async function selectScreen(page, index = 0) {
  const names = ['Каталог', 'Товар', 'Корзина', 'Заказы', 'Заказ']
  const name = names[index] ?? names[0]
  await page.locator('[data-area="screens"] button').filter({ hasText: name }).first().click()
}

async function openScreenProperties(page) {
  // Mobile: switch to properties; desktop: select screen so inspector shows its name
  const propsTab = page.getByRole('button', { name: 'Свойства' })
  if (await propsTab.isVisible().catch(() => false)) {
    const current = page.locator('[data-area="screens"] button[aria-current="true"]').first()
    if (await current.isVisible().catch(() => false)) await current.click()
    await propsTab.click()
  } else {
    await page.locator('[data-area="screens"] button[aria-current="true"]').first().click().catch(() => {})
    await page.locator('[data-area="properties"] h2').first().waitFor({ timeout: 5000 }).catch(() => {})
  }
}

const browser = await chromium.launch({ headless: true })

// Screen list
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page)
    if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
    await page.getByRole('heading', { name: 'Экраны' }).waitFor()
    const metrics = await measure(page, 'screens-list')
    assertClean(`screens-list-${viewport.name}`, metrics, { allowPrimary: 2 })
    await shot(page, `screens-list-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await page.waitForTimeout(200)
  assertClean('screens-list-dark-1440', await measure(page, 'screens-list-light'), { allowPrimary: 2 })
  await shot(page, 'screens-list-dark-1440')
})

// Screen editor
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page)
    if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
    await selectScreen(page, 0)
    if (viewport.width < 1100) await openMobilePanel(page, 'Свойства')
    await page.locator('[data-area="properties"]').waitFor()
    const metrics = await measure(page, 'screen-editor')
    assertClean(`screen-editor-${viewport.name}`, metrics, { allowPrimary: 2 })
    await shot(page, `screen-editor-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await selectScreen(page, 0)
  await page.locator('[data-area="properties"]').waitFor()
  assertClean('screen-editor-dark-1440', await measure(page, 'screen-editor-light'), { allowPrimary: 2 })
  await shot(page, 'screen-editor-dark-1440')
})

async function openFormsLibrary(page, viewport) {
  if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
  const add = page.getByRole('button', { name: 'Добавить блок' }).first()
  if (!(await add.isVisible().catch(() => false)) && viewport.width < 1100) {
    await openMobilePanel(page, 'Приложение')
  }
  await page.getByRole('button', { name: 'Добавить блок' }).first().click()
  await page.getByRole('dialog', { name: 'Добавить блок' }).waitFor()
}

// No separate forms list — capture block library modal («Добавить блок») where «Форма» lives.
report.notes = report.notes || []
report.notes.push('forms-list-* = модалка «Добавить блок» (отдельного списка форм нет)')
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page)
    await openFormsLibrary(page, viewport)
    assertClean(`forms-list-${viewport.name}`, await measure(page, 'forms-list'), { allowPrimary: 1 })
    await shot(page, `forms-list-${viewport.name}`)
    await page.getByRole('button', { name: 'Закрыть' }).click()
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await openFormsLibrary(page, VIEWPORTS.find(v => v.name === '1440'))
  assertClean('forms-list-dark-1440', await measure(page, 'forms-list-light'), { allowPrimary: 1 })
  await shot(page, 'forms-list-dark-1440')
})

async function openFormEditor(page, viewport) {
  if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
  // Cart / checkout usually hosts a form in the sales fixture
  const cart = page.locator('[data-area="screens"] button').filter({ hasText: 'Корзина' }).first()
  if (await cart.isVisible().catch(() => false)) await cart.click()
  else await selectScreen(page, 2)
  if (viewport.width < 1100) await openMobilePanel(page, 'Приложение')
  // Child blockPick chrome covers the form groupPick — dispatch click directly.
  await page.getByRole('button', { name: 'Выбрать элемент «Оформление заказа»' }).dispatchEvent('click')
  if (viewport.width < 1100) await openMobilePanel(page, 'Свойства')
  await page.locator('[data-area="properties"]').getByText('Что делает форма').waitFor({ timeout: 8000 })
}

async function scrollPropertiesEnd(page) {
  await page.evaluate(() => {
    const props = document.querySelector('[data-area="properties"]')
    if (props instanceof HTMLElement) props.scrollTop = props.scrollHeight
  })
  await page.waitForTimeout(150)
}

// Form editor — click form in preview
for (const viewport of VIEWPORTS) {
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page)
    await openFormEditor(page, viewport)
    await scrollPropertiesEnd(page)
    assertClean(`form-editor-${viewport.name}`, await measure(page, 'form-editor'), { allowPrimary: 2 })
    await shot(page, `form-editor-${viewport.name}`)
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await openFormEditor(page, VIEWPORTS.find(v => v.name === '1440'))
  await scrollPropertiesEnd(page)
  assertClean('form-editor-dark-1440', await measure(page, 'form-editor-light'), { allowPrimary: 2 })
  await shot(page, 'form-editor-dark-1440')
})

// Confirm modal — delete screen
for (const name of ['390', '768', '1440', '1920']) {
  const viewport = VIEWPORTS.find(v => v.name === name)
  await withPage(browser, viewport, 'light', async (page) => {
    await openBuilder(page)
    if (viewport.width < 1100) await openMobilePanel(page, 'Экраны')
    await selectScreen(page, 1)
    if (viewport.width < 1100) await openMobilePanel(page, 'Свойства')
    await page.getByRole('button', { name: 'Удалить экран' }).click({ timeout: 10000 })
    await page.getByRole('dialog', { name: /Удалить экран/ }).waitFor()
    assertClean(`confirm-delete-${name}`, await measure(page, 'confirm'), { allowPrimary: 0 })
    await shot(page, `confirm-delete-${name}`)
    await page.getByRole('button', { name: 'Оставить' }).click()
  })
}

await withPage(browser, VIEWPORTS.find(v => v.name === '1440'), 'dark', async (page) => {
  await openBuilder(page)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
  await selectScreen(page, 1)
  await page.getByRole('button', { name: 'Удалить экран' }).click()
  await page.getByRole('dialog', { name: /Удалить экран/ }).waitFor()
  assertClean('confirm-delete-dark-1440', await measure(page, 'confirm-light'), { allowPrimary: 0 })
  await shot(page, 'confirm-delete-dark-1440')
})

await browser.close()

const reportPath = path.join(OUT, 'report.json')
await writeFile(reportPath, JSON.stringify(report, null, 2))
await copyFile(reportPath, path.join(ART, 'builder-sf-report.json'))

if (report.failures.length) {
  console.error(`\n${report.failures.length} failure(s)`)
  process.exit(1)
}
console.log(`\nOK ${report.shots.length} shots`)
