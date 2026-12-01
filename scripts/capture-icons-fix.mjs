/**
 * Скриншоты и геометрическая самопроверка перерисованных значков:
 * car (Автосервис), events (Мероприятия), tools (Ремонт), flowers (Цветы).
 *
 * Генерирует:
 * - glyph-zoom.png: 4 значка на 16 / 24 / 48 / 96px
 * - icon-set-sheet.png: полный набор из 28 значков (светлая и тёмная темы)
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const OUT = '/opt/cursor/artifacts'
const ART = '/agent/repos/TableApp/artifacts/app-icons-fix'
const GLYPHS = '/agent/repos/TableApp/apps/web/src/components/ui/app-icon-glyphs.tsx'
const TMP = '/tmp/icon-fix-audit'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })
await mkdir(TMP, { recursive: true })

function stripJsx(markup) {
  return markup
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, '')
    .replace(/<>|<\/>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractGlyph(source, key) {
  const start = source.indexOf(`  ${key}: (`)
  if (start < 0) throw new Error(`glyph ${key} not found`)
  let i = source.indexOf('(', start) + 1
  let depth = 1
  let end = i
  while (depth > 0 && end < source.length) {
    const c = source[end++]
    if (c === '(') depth += 1
    else if (c === ')') depth -= 1
  }
  return stripJsx(source.slice(i, end - 1))
}

function extractAll(source) {
  const keys = [...source.matchAll(/^\s{2}(\w+):\s*\(/gm)].map((m) => m[1])
  const out = {}
  for (const key of keys) out[key] = extractGlyph(source, key)
  return out
}

const labels = {
  shop: 'Магазин', flowers: 'Цветы', cafe: 'Кафе', salon: 'Салон красоты', barber: 'Барбершоп',
  fitness: 'Фитнес', medical: 'Медицина', dental: 'Стоматология', car: 'Автосервис', warehouse: 'Склад',
  delivery: 'Доставка', orders: 'Заказы', clients: 'Клиенты', calendar: 'Запись', finance: 'Финансы',
  tasks: 'Задачи', realestate: 'Недвижимость', education: 'Обучение', events: 'Мероприятия', tools: 'Ремонт',
  animals: 'Животные', clothes: 'Одежда', devices: 'Техника', documents: 'Документы', projects: 'Проекты',
  factory: 'Производство', rental: 'Прокат', general: 'Общее',
}

const focusKeys = ['car', 'events', 'tools', 'flowers']
const source = await readFile(GLYPHS, 'utf8')
const glyphs = extractAll(source)

function svg(markup, size, sw = 1.75, attrs = '') {
  return `<svg ${attrs} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`
}

const zoomHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
body{margin:24px;font-family:system-ui,-apple-system,sans-serif;background:#F6F4EF;color:#141516}
h1{font-size:18px;margin:0 0 6px}
p.sub{margin:0 0 18px;font-size:13px;color:#555}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
.card{background:#fff;border:1px solid #E3E3DF;border-radius:14px;padding:18px}
.card h2{margin:0 0 14px;font-size:14px;font-weight:600;display:flex;justify-content:space-between}
.card h2 span{font-weight:400;color:#6E6D74;font-family:ui-monospace,monospace;font-size:12px}
.row{display:flex;align-items:flex-end;gap:22px;color:#2462D6}
.item{display:grid;justify-items:center;gap:6px}
.item .cap{font-size:11px;color:#6E6D74;font-family:ui-monospace,monospace}
.box96{background:repeating-conic-gradient(#F4F5F7 0 25%, #FFFFFF 0 50%) 50% / 12px 12px;border:1px solid #E3E3DF;border-radius:10px;padding:4px;display:inline-flex}
</style></head><body>
<h1>Перерисованные значки · 16 / 24 / 48 / 96px</h1>
<p class="sub">Сетка 24×24, stroke 2 (в наборе наследует stroke-width 1.75), скругления round, оптический центр (12, 12)</p>
<div class="grid">${focusKeys.map((key) => `
  <div class="card">
    <h2>${labels[key]} <span>${key}</span></h2>
    <div class="row">
      ${[16, 24, 48].map((s) => `<div class="item">${svg(glyphs[key], s, 2)}<div class="cap">${s}px</div></div>`).join('')}
      <div class="item"><div class="box96">${svg(glyphs[key], 96, 2, `data-check="${key}"`)}</div><div class="cap">96px</div></div>
    </div>
  </div>`).join('')}
</div>
</body></html>`

function sheetSection(scheme) {
  const dark = scheme === 'dark'
  const page = dark ? '#16171A' : '#F6F4EF'
  const fg = dark ? '#ECECEE' : '#141516'
  const cell = dark ? '#1F2A3D' : '#E9F0FE'
  const ink = dark ? '#B7CBF8' : '#2462D6'
  const border = dark ? '#2C2D33' : '#E3E3DF'
  const focusBorder = dark ? '#5F8FF3' : '#2462D6'
  const keys = Object.keys(labels)
  return `<section style="background:${page};color:${fg};padding:24px;font-family:system-ui,-apple-system,sans-serif">
<h1 style="font-size:18px;margin:0 0 14px">Набор значков (28) · ${dark ? 'тёмная' : 'светлая'}</h1>
<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:12px">${keys.map((key) => {
    const hi = focusKeys.includes(key)
    return `
  <div style="display:grid;justify-items:center;gap:8px;padding:14px;background:${cell};border-radius:12px;border:${hi ? '2px' : '1px'} solid ${hi ? focusBorder : border};color:${ink}">
    <div style="display:flex;gap:14px;align-items:flex-end">${svg(glyphs[key], 24, 1.75)}${svg(glyphs[key], 64, 1.75)}</div>
    <div style="font-size:12px;text-align:center;color:${fg};font-weight:${hi ? 600 : 400}">${labels[key]}</div>
  </div>`
  }).join('')}
</div></section>`
}

const sheetHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/></head><body style="margin:0">
${sheetSection('light')}
${sheetSection('dark')}
</body></html>`

const zoomFile = path.join(TMP, 'glyph-zoom.html')
const sheetFile = path.join(TMP, 'icon-set-sheet.html')
await writeFile(zoomFile, zoomHtml)
await writeFile(sheetFile, sheetHtml)

const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 540 } })
  await page.goto('file://' + zoomFile, { waitUntil: 'load' })

  // Геометрическая самопроверка на 96px: ни один элемент не выходит за контур/24×24.
  const report = await page.evaluate(() => {
    const out = {}
    for (const el of document.querySelectorAll('svg[data-check]')) {
      const key = el.getAttribute('data-check')
      const children = [...el.children].map((c) => {
        const b = c.getBBox()
        return {
          tag: c.tagName,
          x1: +b.x.toFixed(2),
          y1: +b.y.toFixed(2),
          x2: +(b.x + b.width).toFixed(2),
          y2: +(b.y + b.height).toFixed(2),
        }
      })
      const x1 = Math.min(...children.map((c) => c.x1))
      const y1 = Math.min(...children.map((c) => c.y1))
      const x2 = Math.max(...children.map((c) => c.x2))
      const y2 = Math.max(...children.map((c) => c.y2))
      out[key] = {
        bounds: { x1, y1, x2, y2 },
        center: { x: +((x1 + x2) / 2).toFixed(2), y: +((y1 + y2) / 2).toFixed(2) },
        children,
      }
    }
    return out
  })
  console.log(JSON.stringify(report, null, 2))

  // Жёсткие проверки границ (stroke 2 -> запас >= 1.5 от краёв 0..24)
  for (const [key, data] of Object.entries(report)) {
    const { x1, y1, x2, y2 } = data.bounds
    if (x1 < 1.5 || y1 < 1.5 || x2 > 22.5 || y2 > 22.5) {
      throw new Error(`${key} exceeds safe 24x24 bounds: ${JSON.stringify(data.bounds)}`)
    }
    if (Math.abs(data.center.x - 12) > 0.5 || Math.abs(data.center.y - 12) > 0.5) {
      throw new Error(`${key} off-center: ${JSON.stringify(data.center)}`)
    }
  }
  // Билет: перфорация строго внутри контура с запасом >= 2.0 по вертикали (с учётом stroke 2 -> >= 1.0 белого поля)
  const [ticketOuter, ticketPerf] = report.events.children
  if (ticketPerf.y1 - ticketOuter.y1 < 2 || ticketOuter.y2 - ticketPerf.y2 < 2) {
    throw new Error(`events perforation too close/outside outline: ${JSON.stringify(report.events.children)}`)
  }
  // Авто: внутренние линии (окна/порог) не выходят за пределы контура кузова
  const [carBody, carChassis, carBelt, carPillar] = report.car.children
  for (const inner of [carChassis, carBelt, carPillar]) {
    if (inner.x1 < carBody.x1 || inner.x2 > carBody.x2 || inner.y1 < carBody.y1 || inner.y2 > carBody.y2) {
      throw new Error(`car inner line exceeds body: ${JSON.stringify(inner)}`)
    }
  }

  const outZoom = path.join(OUT, 'glyph-zoom.png')
  await page.screenshot({ path: outZoom, fullPage: true })
  await copyFile(outZoom, path.join(ART, 'glyph-zoom.png'))
  console.log('ok glyph-zoom')
  await page.close()

  const sheetPage = await browser.newPage({ viewport: { width: 1280, height: 1580 } })
  await sheetPage.goto('file://' + sheetFile, { waitUntil: 'load' })
  const outSheet = path.join(OUT, 'icon-set-sheet.png')
  await sheetPage.screenshot({ path: outSheet, fullPage: true })
  await copyFile(outSheet, path.join(ART, 'icon-set-sheet.png'))
  console.log('ok icon-set-sheet')
  await sheetPage.close()
} finally {
  await browser.close()
}
