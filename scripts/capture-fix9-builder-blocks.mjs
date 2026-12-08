/**
 * Fix9 builder blocks shots: list / selected / add popover / 390.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/fix9-builder-blocks')
const ART = '/opt/cursor/artifacts'
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const flower = JSON.parse(await readFile('/tmp/flower-pr6.json', 'utf8'))
const APP = flower.appId
const SESSION = 'ses_flowerpr6_ws'
const WORKSPACE = 'wsp_flowerpr6visual'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {}, failures: [], appId: APP, headHint: 'fix9-builder-blocks' }

function fail(key, message) {
  report.failures.push({ key, message })
  console.error('FAIL', key, message)
}

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(350)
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
  const screens = page.getByRole('navigation', { name: 'Конструктор' }).getByRole('button', { name: /Экраны/ })
  if (await screens.isVisible().catch(() => false)) await screens.click().catch(() => {})
  await page.waitForTimeout(300)
  await dismiss(page)
}

async function selfCheck(page, key) {
  const info = await page.evaluate(() => {
    const list = document.querySelector('[aria-label="Блоки экрана"]')
    const rows = [...(list?.querySelectorAll('li') ?? [])].map(li => (li.textContent || '').replace(/\s+/g, ' ').trim())
    const add = [...document.querySelectorAll('button')].some(b => /Добавить блок/.test(b.textContent || ''))
    const back = [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Экран' || /^Экран$/.test((b.textContent || '').replace(/\s+/g, ' ').trim()))
    const selectedPreview = document.querySelector('[data-kind][data-selected="true"]')
    const chip = selectedPreview?.querySelector('[class*="blockPick"] > span, [class*="groupPick"] > span')
    const chipBg = chip ? getComputedStyle(chip).backgroundColor : ''
    const dialog = document.querySelector('[role="dialog"]')
    const dialogTitle = dialog?.getAttribute('aria-label') || dialog?.querySelector('h2')?.textContent || ''
    const nativeSelect = [...document.querySelectorAll('select')].some(el => el.offsetParent !== null && el.closest('[data-area="properties"]'))
    const clipped = (() => {
      const root = document.querySelector('[class*="editor"]') || document.body
      return root.scrollWidth > root.clientWidth + 2
    })()
    const avatars = [...document.querySelectorAll('[class*="catalogPhoto"] [data-tone], [class*="photo"] [data-tone], [class*="recordAvatar"][data-tone]')]
      .filter(el => el.offsetParent !== null)
      .map(el => el.getAttribute('data-tone'))
      .filter(tone => tone && tone !== 'neutral')
    const iconLabel = (() => {
      const stack = [...document.querySelectorAll('[data-area="properties"] [class*="stack"], [data-area="properties"] label')].find(el => /^Иконка/.test((el.textContent || '').trim()) || (el.querySelector('[class*="label"]')?.textContent || '') === 'Иконка')
      const btn = stack?.querySelector('button')
      return (btn?.textContent || '').replace(/\s+/g, ' ').trim()
    })()
    const metricIcon = (() => {
      const row = [...document.querySelectorAll('[role="dialog"] button')].find(b => (b.textContent || '').includes('Показатель') && (b.textContent || '').includes('Количество'))
      const group = [...document.querySelectorAll('[role="dialog"] button')].find(b => (b.textContent || '').includes('Группа') && (b.textContent || '').includes('Элементы в одном'))
      const metricSvg = row?.querySelector('svg')?.outerHTML || ''
      const groupSvg = group?.querySelector('svg')?.outerHTML || ''
      return { distinct: Boolean(metricSvg && groupSvg && metricSvg !== groupSvg), hasMetric: Boolean(row), hasGroup: Boolean(group) }
    })()
    const textIcons = (() => {
      const heading = [...document.querySelectorAll('[role="dialog"] button')].find(b => /^\s*Заголовок/.test(b.textContent || '') || (b.textContent || '').includes('Заголовок') && (b.textContent || '').includes('Название раздела'))
      const text = [...document.querySelectorAll('[role="dialog"] button')].find(b => (b.textContent || '').includes('Текст') && (b.textContent || '').includes('Описание или пояснение'))
      const headingSvg = heading?.querySelector('svg')?.outerHTML || ''
      const textSvg = text?.querySelector('svg')?.outerHTML || ''
      return { distinct: Boolean(headingSvg && textSvg && headingSvg !== textSvg), hasHeading: Boolean(heading), hasText: Boolean(text) }
    })()
    const emptyHint = ([...document.querySelectorAll('[data-area="properties"] p, [class*="blocksSection"] p')].map(el => (el.textContent || '').trim()).find(t => /Пока нет блоков|шаблона|готовой|Добавьте/.test(t)) || '')
    return { rows, add, back, hasSelectedPreview: Boolean(selectedPreview), chipBg, dialogTitle, nativeSelect, clipped, rowCount: rows.length, tintedAvatars: avatars, iconLabel, metricIcon, textIcons, emptyHint }
  })
  report.checks[key] = info
  if (key === 'list' || key === '390') {
    if (info.rowCount < 1) fail(key, 'blocks list empty')
    if (!info.add) fail(key, 'Добавить блок missing')
  }
  if (key === '390') {
    if (!info.iconLabel) fail(key, 'icon label missing')
    if (/Текущая иконка/i.test(info.iconLabel)) fail(key, `generic icon label: ${info.iconLabel}`)
  }
  if (key === 'selected') {
    if (!info.back) fail(key, 'missing Экран back link')
    if (!info.hasSelectedPreview) fail(key, 'preview selection missing')
    if (!info.chipBg || info.chipBg === 'rgba(0, 0, 0, 0)') fail(key, `selected chip missing: ${info.chipBg}`)
    if (info.tintedAvatars?.length) fail(key, `tinted placeholders: ${info.tintedAvatars.join(',')}`)
  }
  if (key === 'add') {
    if (!/Добавить блок/.test(info.dialogTitle)) fail(key, `add popover missing: ${info.dialogTitle}`)
    if (!info.metricIcon?.distinct) fail(key, 'Показатель icon not distinct from Группа')
    if (!info.textIcons?.distinct) fail(key, 'Текст icon not distinct from Заголовок')
  }
  if (key === 'today-props') {
    if (!info.rows.some(r => /Показатели/.test(r))) fail(key, 'template KPI block missing from list')
    if (!info.rows.some(r => /Собрать в ближайшие/.test(r))) fail(key, 'assemble block missing')
    if (!info.rows.some(r => /Доставки по часам/.test(r))) fail(key, 'slots block missing')
    if (!info.rows.some(r => /Скоро продать/.test(r))) fail(key, 'soon block missing')
    if (/Пока нет блоков/.test(info.emptyHint || '')) fail(key, 'contradictory empty-state still shown')
    if (!info.add) fail(key, 'Добавить блок missing on today')
  }
  if (info.clipped) fail(key, 'horizontal clip')
  if (info.nativeSelect) fail(key, 'native select in properties')
  console.log('check', key, JSON.stringify(info))
  return info
}

async function selfCheckToday(page, key) {
  const info = await page.evaluate(() => {
    const root = document.querySelector('[data-flower-today]')
    const panel = root?.querySelector('[data-shell-panel]')
    const panelBorder = panel ? getComputedStyle(panel).borderTopWidth : ''
    const panelBg = panel ? getComputedStyle(panel).backgroundColor : ''
    const cards = root?.querySelector('[data-cards]')
    const tiles = [...(cards?.children ?? [])]
    const labels = tiles.map(tile => (tile.querySelector('p, small')?.textContent || '').trim())
    const values = tiles.map(tile => {
      const value = [...tile.querySelectorAll('p')].at(-1) || tile.querySelector('b, strong')
      return getComputedStyle(value || tile).fontWeight
    })
    const gaps = cards ? getComputedStyle(cards).gap || getComputedStyle(cards).columnGap : ''
    const columns = cards ? getComputedStyle(cards).gridTemplateColumns.split(' ').filter(Boolean).length : 0
    const section = root?.querySelector('section h2')
    const sectionPad = section ? (() => {
      const panelEl = section.closest('[data-shell-panel]')
      return panelEl ? getComputedStyle(panelEl).paddingLeft : ''
    })() : ''
    const clipped = (root?.scrollWidth || 0) > (root?.clientWidth || 0) + 2
    const truncating = tiles.some(tile => [...tile.querySelectorAll('p')].some(p => {
      const style = getComputedStyle(p)
      if (style.textOverflow === 'ellipsis' && p.scrollWidth > p.clientWidth + 1) return true
      return p.scrollWidth > p.clientWidth + 2 && style.overflow !== 'visible'
    }))
    const widths = tiles.map(tile => Math.round(tile.getBoundingClientRect().width))
    const even = widths.length === 3 && Math.max(...widths) - Math.min(...widths) <= 2
    return {
      panelBorder,
      panelBg,
      labels,
      tileCount: tiles.length,
      columns,
      gaps,
      valueWeights: values,
      sectionPad,
      clipped,
      truncating,
      widths,
      even,
      hasAssemble: Boolean(root?.textContent?.includes('Собрать в ближайшие')),
    }
  })
  report.checks[key] = info
  if (info.tileCount < 3) fail(key, `expected 3 KPI tiles, got ${info.tileCount}`)
  if (info.columns !== 3) fail(key, `expected 3 equal columns, got ${info.columns} (${info.widths?.join(',')})`)
  if (!info.even) fail(key, `KPI tile widths uneven: ${info.widths?.join(',')}`)
  if (info.truncating) fail(key, 'KPI label/value truncated with ellipsis')
  if (!info.labels.includes('Выручка') || !info.labels.includes('Чеки') || !info.labels.includes('В работе')) {
    fail(key, `KPI labels incomplete: ${info.labels.join(',')}`)
  }
  const borderPx = Number.parseFloat(info.panelBorder || '0')
  if (borderPx > 0.5) fail(key, `outer panel still bordered: ${info.panelBorder}`)
  if (info.clipped) fail(key, 'today horizontal clip')
  if (!info.hasAssemble) fail(key, 'assemble section missing')
  console.log('check', key, JSON.stringify(info))
  return info
}

const browser = await chromium.launch({ headless: true })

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
  // Flower «Сегодня» is a custom screen without root blocks — use «Товары».
  const goods = page.locator('[data-group="team"]').getByRole('button', { name: 'Товары' })
  if (await goods.isVisible().catch(() => false)) {
    await goods.click()
    await page.waitForTimeout(600)
    await dismiss(page)
  }
  await page.waitForSelector('[aria-label="Блоки экрана"]', { timeout: 60000 })
  await dismiss(page)
  await selfCheck(page, 'list')
  await shot(page, 'fix9-builder-blocks-1440')

  const firstBlock = page.locator('[aria-label="Блоки экрана"] li').first().locator('button[class*="blockRowMain"], button').first()
  await firstBlock.click()
  await page.waitForTimeout(500)
  await selfCheck(page, 'selected')
  await shot(page, 'fix9-builder-selected-1440')

  // Keep selection for insert-after; open add popover.
  await page.getByRole('button', { name: 'Добавить блок' }).first().click()
  await page.waitForSelector('[role="dialog"]', { timeout: 15000 })
  await selfCheck(page, 'add')
  await shot(page, 'fix9-builder-add-1440')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(200)
  // Ensure library sheet/scrim is gone before navigating screens.
  for (let i = 0; i < 3; i++) {
    if (await page.locator('[data-sheet="true"], [role="dialog"]').first().isVisible().catch(() => false)) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
      continue
    }
    break
  }
  await dismiss(page)

  // Flower «Сегодня» KPI layout (owner home).
  const today = page.locator('[data-group="team"]').getByRole('button', { name: 'Сегодня' })
  if (await today.isVisible().catch(() => false)) {
    await today.click({ force: true })
    await page.waitForTimeout(700)
    await dismiss(page)
  }
  await page.waitForSelector('[data-flower-today]', { timeout: 30000 })
  await selfCheckToday(page, 'today-1440')
  await shot(page, 'fix9-today-1440')
  await selfCheck(page, 'today-props')
  await shot(page, 'fix9-builder-today-props-1440')
  await context.close()
}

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
  if (await picker.isVisible().catch(() => false)) {
    await picker.click()
    await page.waitForTimeout(200)
    const goods = page.getByRole('dialog').getByRole('button', { name: 'Товары' })
    if (await goods.isVisible().catch(() => false)) await goods.click()
    else await page.keyboard.press('Escape')
    await page.waitForTimeout(400)
  }
  const propsTab = page.getByRole('button', { name: 'Свойства' })
  if (await propsTab.isVisible().catch(() => false)) await propsTab.click()
  await page.waitForTimeout(400)
  await page.waitForSelector('[aria-label="Блоки экрана"]', { timeout: 30000 })
  await selfCheck(page, '390')
  await shot(page, 'fix9-builder-blocks-390')

  const appTab = page.getByRole('button', { name: 'Приложение' })
  if (await appTab.isVisible().catch(() => false)) await appTab.click()
  await page.waitForTimeout(300)
  await dismiss(page)
  const picker2 = page.locator('[class*="screenPickerTrigger"]')
  if (await picker2.isVisible().catch(() => false)) {
    await picker2.click()
    await page.waitForTimeout(250)
    const todayOpt = page.getByRole('dialog').getByRole('button', { name: 'Сегодня' })
    if (await todayOpt.isVisible().catch(() => false)) await todayOpt.click()
    else await page.keyboard.press('Escape')
    await page.waitForTimeout(600)
  }
  await page.waitForSelector('[data-flower-today]', { timeout: 30000 })
  await selfCheckToday(page, 'today-390')
  await shot(page, 'fix9-today-390')
  await context.close()
}

await browser.close()
await writeFile(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (report.failures.length) process.exit(1)
