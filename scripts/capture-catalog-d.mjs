/**
 * Скриншоты каталога D после ревью #79 (объединение колонки, тост в 1 строку,
 * блок «Исправлено», ширина текста до кнопки).
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/catalog-d')
const ART = '/opt/cursor/artifacts'
const MEANING = path.join(ROOT, 'packages/import/fixtures/meaning.xlsx')
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const SESSION = (await readFile('/tmp/import-session-shot/session.txt', 'utf8')).trim()

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

const report = { shots: [], checks: {} }

async function shot(page, name) {
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  })
  await page.waitForTimeout(300)
  const file = path.join(OUT, `${name}.png`)
  await page.screenshot({ path: file })
  await copyFile(file, path.join(ART, `${name}.png`))
  report.shots.push(name)
  console.log('ok', name)
}

async function dismissHelp(page) {
  const help = page.getByRole('button', { name: 'Понятно' })
  if (await help.isVisible().catch(() => false)) await help.click()
}

async function openMeaning(page) {
  await page.locator('input[type="file"]').setInputFiles(MEANING)
  await page.getByRole('table', { name: 'Предпросмотр данных' }).waitFor({ timeout: 60_000 })
  await page.getByText(/Осталось \d+|Все проблемы решены/).first().waitFor({ timeout: 60_000 })
}

async function withPage(browser, viewport, theme, run) {
  const context = await browser.newContext({ viewport })
  await context.addCookies([{ name: 'tableapp_session', value: SESSION, url: BASE }])
  const page = await context.newPage()
  await page.goto(`${BASE}/import`, { waitUntil: 'networkidle' })
  await dismissHelp(page)
  if (theme === 'dark') {
    await page.evaluate(() => {
      document.documentElement.dataset.theme = 'dark'
      for (const el of document.querySelectorAll('[data-scheme]')) el.setAttribute('data-scheme', 'light')
    })
    await page.waitForTimeout(200)
  }
  await run(page)
  await context.close()
}

async function geometry(page) {
  return page.evaluate(() => {
    const root = document.documentElement
    const blocks = [...document.querySelectorAll('[class*="problemBlock"]')]
    const typeBlocks = blocks.filter((block) => block.textContent.includes('Оставить текстом'))
    const phoneBlocks = blocks.filter((block) => /колонке «Телефон»/i.test(block.textContent))
    const stackedTypeButtons = []
    for (const block of typeBlocks) {
      const actions = block.querySelector('[class*="formActions"]')
      const own = actions ? [...actions.querySelectorAll('button')] : []
      if (own.length !== 1) stackedTypeButtons.push({ text: block.textContent.slice(0, 40), count: own.length })
    }
    const wrapped = []
    const actionButtons = [...document.querySelectorAll('[class*="problemBlock"] [class*="formActions"] button')]
    for (const b of actionButtons) {
      const r = b.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const range = document.createRange()
      range.selectNodeContents(b)
      const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
      if (lines.size > 1) wrapped.push({ text: b.textContent, lines: lines.size })
    }

    // Свободное место у текста блока «Дата визита» до кнопки и перенос фразы.
    let dateWrap = null
    const dateBlock = blocks.find((block) => block.textContent.includes('Дата визита') && block.textContent.includes('Нераспознанные'))
    if (dateBlock) {
      const text = dateBlock.querySelector('[class*="problemText"]')
      const btn = dateBlock.querySelector('[class*="formActions"] button')
      const head = dateBlock.querySelector('[class*="sheetFixHead"]')
      const tr = text.getBoundingClientRect()
      const br = btn.getBoundingClientRect()
      const full = text.textContent
      const lines = []
      let acc = ''
      let prevTop = null
      const node = text.firstChild
      if (node && node.nodeType === 3) {
        for (let i = 0; i < full.length; i += 1) {
          const range = document.createRange()
          range.setStart(node, i)
          range.setEnd(node, i + 1)
          const top = Math.round(range.getBoundingClientRect().top)
          if (prevTop === null) prevTop = top
          if (top !== prevTop) {
            lines.push(acc)
            acc = full[i]
            prevTop = top
          } else acc += full[i]
        }
        if (acc) lines.push(acc)
      }
      dateWrap = {
        display: getComputedStyle(head).display,
        columns: getComputedStyle(head).gridTemplateColumns,
        textWidth: Math.round(tr.width),
        gapBeforeBtn: Math.round(br.left - tr.right),
        lines,
        phraseSplit: lines.some((line) => /Нераспознанные\s*$/.test(line.trim()) || /^станут пустыми/.test(line.trim())),
      }
    }

    const panel = document.querySelector('[class*="problemPanel"]')
    const panelText = panel?.textContent ?? ''
    const counter = panelText.match(/Осталось (\d+) (проблем[аыь]?)(?![А-Яа-яЁё])/)
    let pluralOk = true
    if (counter) {
      const n = Number(counter[1])
      const word = counter[2]
      const ones = n % 10
      const tens = n % 100
      const expected = tens >= 11 && tens <= 14 ? 'проблем' : ones === 1 ? 'проблема' : ones >= 2 && ones <= 4 ? 'проблемы' : 'проблем'
      pluralOk = word === expected
    }
    const meter = panel?.querySelector('[class*="problemMeter"] span')
    const meterColor = meter ? getComputedStyle(meter).backgroundColor : ''
    const switchEl = panel?.querySelector('[role="switch"]')
    const toast = document.querySelector('[class*="toastHost"]')
    const toastBox = toast?.querySelector('[class*="toast"]')
    const toastBody = toastBox?.querySelector('[class*="toastBody"]')
    let toastInfo = null
    if (toastBox && toastBody) {
      const bodyStyle = getComputedStyle(toastBody)
      const range = document.createRange()
      range.selectNodeContents(toastBody)
      const lineTops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
      toastInfo = {
        align: getComputedStyle(toastBox).alignItems,
        whiteSpace: bodyStyle.whiteSpace,
        lines: lineTops.size,
        text: toastBody.textContent,
        bottom: Math.round(window.innerHeight - toast.getBoundingClientRect().bottom),
      }
    }
    const fixed = document.querySelector('[class*="problemFixed"]')
    return {
      overflowX: root.scrollWidth - root.clientWidth,
      problemBlocks: blocks.length,
      typeBlocks: typeBlocks.length,
      phoneBlocks: phoneBlocks.length,
      stackedTypeButtons,
      wrappedButtons: wrapped,
      nativeControls: document.querySelectorAll('select, input[type="checkbox"], input[type="radio"], input[type="date"]').length,
      counter: counter ? counter[0] : null,
      pluralOk,
      isoDatesInPanel: (panelText.match(/\d{4}-\d{2}-\d{2}/g) ?? []).length,
      hasSwitch: Boolean(switchEl),
      meterColor,
      dateWrap,
      toastInfo,
      fixedOpen: fixed?.getAttribute('data-open') != null,
      fixedLabel: fixed?.querySelector('[class*="problemFixedToggle"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      pendingNote: /требуют вашего решения|требует вашего решения/.test(panelText),
    }
  })
}

function isBlueOrGreen(rgb) {
  const m = String(rgb).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/)
  if (!m) return false
  const r = Number(m[1])
  const g = Number(m[2])
  const b = Number(m[3])
  return b > r + 20 || g > r + 20
}

function verdict(name, geo, extra = {}) {
  const problems = []
  if (geo.overflowX > 0) problems.push(`horizontal overflow ${geo.overflowX}px`)
  if (geo.stackedTypeButtons?.length) problems.push(`type blocks with ≠1 action: ${JSON.stringify(geo.stackedTypeButtons)}`)
  if (geo.wrappedButtons.length) problems.push(`wrapped buttons: ${JSON.stringify(geo.wrappedButtons)}`)
  if (geo.nativeControls > 0) problems.push(`native controls: ${geo.nativeControls}`)
  if (!geo.pluralOk) problems.push(`plural mismatch: ${geo.counter}`)
  if (geo.isoDatesInPanel > 0) problems.push('ISO date in panel text')
  if (geo.hasSwitch === false) problems.push('missing filter switch')
  if (geo.meterColor && !isBlueOrGreen(geo.meterColor)) problems.push(`meter not accent/success: ${geo.meterColor}`)
  if (geo.phoneBlocks > 1) problems.push(`duplicate phone blocks: ${geo.phoneBlocks}`)
  if (extra.requireDateFit && geo.dateWrap?.phraseSplit) {
    problems.push(`date phrase still wraps with gap=${geo.dateWrap.gapBeforeBtn} textWidth=${geo.dateWrap.textWidth}`)
  }
  if (extra.requireToast) {
    if (!geo.toastInfo) problems.push('toast missing')
    else {
      if (geo.toastInfo.align !== 'center') problems.push(`toast align=${geo.toastInfo.align}`)
      if (geo.toastInfo.whiteSpace !== 'nowrap') problems.push(`toast white-space=${geo.toastInfo.whiteSpace}`)
      if (geo.toastInfo.lines > 1) problems.push(`toast lines=${geo.toastInfo.lines}`)
      if (/требуют|требует/.test(geo.toastInfo.text)) problems.push('toast still has pending-types note')
      if (geo.toastInfo.bottom < 8) problems.push(`toast too low: ${geo.toastInfo.bottom}`)
    }
  }
  if (extra.requireFixed) {
    if (!geo.fixedLabel || !/^Исправлено:\s*\d+/.test(geo.fixedLabel)) problems.push(`fixed block missing: ${geo.fixedLabel}`)
  }
  if (extra.requirePendingNote && !geo.pendingNote) problems.push('missing pending-types note in summary')
  report.checks[name] = { ...geo, ok: problems.length === 0, problems }
  console.log(name, problems.length === 0 ? 'OK' : problems)
}

const browser = await chromium.launch({ headless: true })
try {
  for (const width of [390, 768, 1440, 1920]) {
    await withPage(browser, { width, height: width < 800 ? 844 : 1000 }, 'light', async (page) => {
      await openMeaning(page)
      await page.evaluate(() => window.scrollTo(0, 0))
      verdict(`light-${width}`, await geometry(page), { requireDateFit: width >= 1440 })
      await shot(page, `catalog-d-${width}`)
    })
  }

  await withPage(browser, { width: 1440, height: 1000 }, 'dark', async (page) => {
    await openMeaning(page)
    await page.evaluate(() => window.scrollTo(0, 0))
    verdict('light-1440', await geometry(page), { requireDateFit: true })
    await shot(page, 'catalog-d-dark-1440')
  })

  await withPage(browser, { width: 1440, height: 1000 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Исправить автоматически' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await page.locator('[class*="problemFixed"]').first().scrollIntoViewIfNeeded().catch(() => {})
    await page.waitForTimeout(200)
    await shot(page, 'catalog-d-undo-toast-1440')
    await shot(page, 'catalog-d-after-autofix-1440')
    verdict('after-autofix-1440', await geometry(page), {
      requireToast: true,
      requireFixed: true,
      requirePendingNote: true,
      requireDateFit: true,
    })
    // Нет дубля «Телефон»: тип-блок есть, value-done про телефоны — нет.
    const body = await page.locator('body').innerText()
    const phoneDone = /Телефоны в «Телефон» приведены/.test(body)
    const phoneType = /похожи на телефоны/.test(body)
    report.checks.noPhoneDuplicate = { ok: !(phoneDone && phoneType), phoneDone, phoneType }
    if (phoneDone && phoneType) console.log('noPhoneDuplicate FAIL')
    else console.log('noPhoneDuplicate OK')
  })

  await withPage(browser, { width: 390, height: 844 }, 'light', async (page) => {
    await openMeaning(page)
    await page.getByRole('button', { name: 'Исправить автоматически' }).click()
    await page.getByRole('button', { name: 'Отменить' }).waitFor({ timeout: 15_000 })
    await page.waitForTimeout(400)
    await shot(page, 'catalog-d-undo-toast-390')
    verdict('undo-toast-390', await geometry(page), { requireToast: true })
  })
} finally {
  await browser.close()
}

const failed = Object.entries(report.checks).filter(([, value]) => value.ok === false)
report.ok = failed.length === 0
await writeFile(path.join(OUT, 'selfcheck.json'), JSON.stringify(report, null, 2))
console.log(report.ok ? 'self-check OK' : `self-check FAILED: ${failed.map(([name]) => name).join(', ')}`)
console.log('done →', OUT)
