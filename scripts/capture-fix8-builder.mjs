/**
 * Fix8 builder checklist shots: 1440 / 390 / client screen.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/fix8-builder')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const flower = JSON.parse(await readFile('/tmp/flower-pr6.json', 'utf8'))
const APP = flower.appId
const SESSION = 'ses_flowerpr6_ws'
const WORKSPACE = 'wsp_flowerpr6visual'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: APP, headHint: 'fix8-builder' }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(400)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  await copyFile(file, path.join(ART, `${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismiss(page) {
  for (let i = 0; i < 4; i++) {
    const help = page.getByRole('button', { name: /Понятно|Закрыть|Остаться|Оставить|Отмена|Пропустить/ })
    if (await help.first().isVisible().catch(() => false)) {
      await help.first().click().catch(() => {})
      await page.waitForTimeout(120)
      continue
    }
    break
  }
  if (await page.locator('[role="dialog"]').first().isVisible().catch(() => false)) {
    await page.keyboard.press('Escape')
    await page.waitForTimeout(120)
  }
}

async function openBuilder(page) {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(`${BASE}/apps/${APP}`, { waitUntil: 'domcontentloaded', timeout: 90000 })
  await page.waitForSelector('nav[aria-label="Конструктор"]', { timeout: 60000 })
  await dismiss(page)
  // Ensure screens step
  const screens = page.getByRole('navigation', { name: 'Конструктор' }).getByRole('button', { name: /Экраны/ })
  if (await screens.isVisible().catch(() => false)) await screens.click().catch(() => {})
  await page.waitForTimeout(300)
  await dismiss(page)
}

async function selfCheck(page, key) {
  const info = await page.evaluate(() => {
    const steps = document.querySelector('nav[aria-label="Конструктор"]')
    const current = steps?.querySelector('[data-current], [aria-current="step"]')
    const stepLabels = [...(steps?.querySelectorAll('button') ?? [])].map(b => (b.textContent || '').replace(/\s+/g, ' ').trim())
    const groups = [...document.querySelectorAll('h3')].map(el => el.textContent?.trim()).filter(Boolean)
    const caption = document.querySelector('[class*="previewAudience"]')?.textContent?.trim() || ''
    const builderPreview = document.querySelector('[data-builder-preview]')
    const duplicateNav = builderPreview?.querySelector('[data-navigation]:not([data-navigation="content"])')
    const appNavInPreview = builderPreview?.querySelector('nav, [data-nav-item], [class*="navItems"]')
    const canvas = document.querySelector('[class*="canvasMain"]')
    const canvasBg = canvas ? getComputedStyle(canvas).backgroundColor : ''
    const frameTitle = builderPreview?.querySelector('h1:not(.sr-only)')?.textContent?.trim() || ''
    const propsHeading = [...document.querySelectorAll('[data-area="properties"] h2')].map(el => el.textContent?.trim())
    const addBlockInSidebar = Boolean(document.querySelector('[data-area="screens"]')?.textContent?.includes('Добавить блок'))
    const addBlockInProps = Boolean(document.querySelector('[data-area="properties"]')?.querySelector('button') && [...(document.querySelector('[data-area="properties"]')?.querySelectorAll('button') ?? [])].some(b => /Добавить блок/.test(b.textContent || '')))
    const deviceInHeader = Boolean(document.querySelector('header [aria-label="Размер приложения"]'))
    const deviceInPreview = Boolean(document.querySelector('[class*="previewCaptionRow"] [aria-label="Размер приложения"]'))
    const clipped = (() => {
      const root = document.querySelector('[class*="editor"]') || document.body
      return root.scrollWidth > root.clientWidth + 2
    })()
    const nativeSelect = [...document.querySelectorAll('select')].some(el => el.offsetParent !== null)
    const kpiLabels = [...document.querySelectorAll('[data-flower-today] [class*="kpi"] small')].map(el => el.textContent?.trim())
    const picker = document.querySelector('[class*="screenPickerTrigger"]')
    const kpiBox = document.querySelector('[data-flower-today] [class*="kpis"]')
    const pickerRect = picker?.getBoundingClientRect()
    const kpiRect = kpiBox?.getBoundingClientRect()
    const workspace = document.querySelector('[class*="workspace"]')
    const workspaceCols = workspace ? getComputedStyle(workspace).gridTemplateColumns : ''
    const photoBgs = [...document.querySelectorAll('[class*="photo"], [class*="flowerStorefrontThumb"]')].slice(0, 8).map(el => getComputedStyle(el).backgroundColor)
    return {
      stepText: current?.textContent?.replace(/\s+/g, ' ').trim() || '',
      stepLabels,
      groups,
      caption,
      hasBuilderPreview: Boolean(builderPreview),
      hasDuplicateNav: Boolean(duplicateNav || appNavInPreview),
      canvasBg,
      frameTitle,
      propsHeading,
      addBlockInSidebar,
      addBlockInProps,
      deviceInHeader,
      deviceInPreview,
      clipped,
      nativeSelect,
      kpiLabels,
      pickerLeft: pickerRect ? Math.round(pickerRect.left) : null,
      pickerWidth: pickerRect ? Math.round(pickerRect.width) : null,
      kpiLeft: kpiRect ? Math.round(kpiRect.left) : null,
      kpiWidth: kpiRect ? Math.round(kpiRect.width) : null,
      workspaceCols,
      photoBgs,
    }
  })
  report.checks[key] = info
  if (!info.stepLabels.some(label => /Опубликация/.test(label))) fail(key, `step 3 clipped/missing: ${info.stepLabels.join('|')}`)
  if (!/Экраны|Данные|Опубликация/.test(info.stepText) && !info.stepText) fail(key, 'missing progress current step')
  if (!info.groups.includes('Команда') || !info.groups.includes('Клиенты')) {
    const picker = await page.locator('[class*="screenPickerTrigger"]').isVisible().catch(() => false)
    if (!picker) fail(key, `missing groups: ${info.groups.join(',')}`)
  }
  if (info.hasDuplicateNav) fail(key, 'app nav still visible inside builder preview')
  if (info.frameTitle && /Сегодня|Витрина/.test(info.frameTitle) && info.frameTitle.length < 40) fail(key, `duplicate frame title: ${info.frameTitle}`)
  if (info.deviceInHeader) fail(key, 'device toggle still in top bar')
  if (info.addBlockInSidebar) fail(key, 'Добавить блок still in left list')
  if (key !== '390' && !info.addBlockInProps) fail(key, 'Добавить блок missing from properties')
  if (key !== '390' && !info.propsHeading.includes('Свойства') && !info.propsHeading.includes('Блоки')) fail(key, 'properties rail missing')
  if (/38,\s*109,\s*240|191,\s*219|219,\s*234|224,\s*242/.test(info.canvasBg)) fail(key, `canvas tinted blue: ${info.canvasBg}`)
  if (info.clipped) fail(key, 'horizontal clip')
  if (info.nativeSelect) fail(key, 'native select visible')
  if (key === '390' && info.kpiLabels.some(label => /…|\.\.\./.test(label || '') || (label || '').endsWith('Выруч') || (label || '').endsWith('В раб'))) {
    fail(key, `kpi truncated: ${info.kpiLabels.join('|')}`)
  }
  if (key === '390' && info.workspaceCols && /308px|288px/.test(info.workspaceCols)) {
    fail(key, `workspace still multi-column: ${info.workspaceCols}`)
  }
  if (key === '390' && info.pickerWidth != null && info.kpiWidth != null) {
    if (Math.abs(info.pickerLeft - info.kpiLeft) > 2) fail(key, `kpi inset mismatch picker=${info.pickerLeft} kpi=${info.kpiLeft}`)
    if (info.kpiWidth < info.pickerWidth - 4) fail(key, `kpi narrower than selector: kpi=${info.kpiWidth} picker=${info.pickerWidth}`)
  }
  if (info.photoBgs?.some(bg => /233,\s*240,\s*254|191,\s*219,\s*254|219,\s*234,\s*254/.test(bg))) {
    fail(key, `photo area still blue-tinted: ${info.photoBgs.join(' | ')}`)
  }
  console.log('check', key, JSON.stringify(info))
  return info
}

const browser = await chromium.launch({ headless: true })

// 1440 team screen
{
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  await openBuilder(page)
  await selfCheck(page, '1440')
  await shot(page, 'fix8-builder-1440')

  // Client screen — pick from Клиенты group only (avoid team «Товары»/«Клиенты»).
  const clientBtn = page.locator('[data-group="client"]').getByRole('button', { name: 'Витрина' })
  await clientBtn.scrollIntoViewIfNeeded()
  await clientBtn.click()
  await page.waitForTimeout(500)
  await dismiss(page)
  const clientInfo = await page.evaluate(() => document.querySelector('[class*="previewAudience"]')?.textContent || '')
  report.checks.clientCaption = clientInfo
  if (!/клиент/i.test(clientInfo)) fail('client', `expected client caption, got ${clientInfo}`)
  await shot(page, 'fix8-builder-client-1440')
  await context.close()
}

// 390
{
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  })
  await context.addCookies([
    { name: 'tableapp_session', value: SESSION, url: BASE },
    { name: 'tableapp_workspace', value: WORKSPACE, url: BASE },
  ])
  const page = await context.newPage()
  await openBuilder(page)
  const picker = page.locator('[class*="screenPickerTrigger"]')
  if (!(await picker.isVisible().catch(() => false))) fail('390', 'screen picker missing')
  await selfCheck(page, '390')
  await shot(page, 'fix8-builder-390')
  await context.close()
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (report.failures.length) process.exit(1)
