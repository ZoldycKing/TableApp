/**
 * Скрины: зуб / кошелёк / футболка на 16/24/48/96 + полный набор светлая/тёмная.
 */
import { chromium } from 'playwright'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'artifacts/app-icon-dental')
const ART = '/opt/cursor/artifacts'
const GLYPHS = path.join(ROOT, 'apps/web/src/components/ui/app-icon-glyphs.tsx')

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

function stripJsx(markup) {
  return markup.replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/<>|<\/>/g, '').replace(/\s+/g, ' ').trim()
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

const focus = [
  { key: 'dental', title: 'Стоматология · dental' },
  { key: 'finance', title: 'Финансы · finance' },
  { key: 'clothes', title: 'Одежда · clothes' },
]

const glyphs = extractAll(await readFile(GLYPHS, 'utf8'))

function svg(markup, size, sw = 1.75) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`
}

const zoomHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
body{margin:24px;font-family:system-ui;background:#F6F4EF;color:#141516}
h1{font-size:18px;margin:0 0 6px}
.sub{font-size:13px;color:#666;margin:0 0 16px}
.grid{display:grid;grid-template-columns:1fr;gap:18px}
.card{background:#fff;border:1px solid #E3E3DF;border-radius:14px;padding:16px}
.card h2{font-size:14px;margin:0 0 12px}
.row{display:flex;gap:28px;align-items:flex-end;color:#2462D6}
.item{text-align:center}
.cap{font-size:12px;color:#6E6D74;margin-top:8px;font-family:ui-monospace,monospace}
.box{background:repeating-conic-gradient(#F0F1F3 0 25%,#fff 0 50%) 50%/10px 10px;border:1px solid #E3E3DF;border-radius:10px;padding:6px;display:inline-flex}
</style></head><body>
<h1>Перерисованные значки · 16 / 24 / 48 / 96px</h1>
<p class="sub">Зуб, кошелёк, футболка — стыки без хвостов, пропорции на сетке 24</p>
<div class="grid">${focus.map(({ key, title }) => `
  <div class="card">
    <h2>${title}</h2>
    <div class="row">
      ${[16, 24, 48].map((s) => `<div class="item">${svg(glyphs[key], s, 2)}<div class="cap">${s}px</div></div>`).join('')}
      <div class="item"><div class="box">${svg(glyphs[key], 96, 2)}</div><div class="cap">96px</div></div>
    </div>
  </div>`).join('')}
</div>
</body></html>`

function sheet(scheme) {
  const dark = scheme === 'dark'
  const page = dark ? '#16171A' : '#F6F4EF'
  const fg = dark ? '#ECECEE' : '#141516'
  const cell = dark ? '#1F2A3D' : '#E9F0FE'
  const ink = dark ? '#B7CBF8' : '#2462D6'
  const border = dark ? '#2C2D33' : '#E3E3DF'
  const hi = dark ? '#5F8FF3' : '#2462D6'
  const focusKeys = new Set(focus.map((item) => item.key))
  return `<section style="background:${page};color:${fg};padding:24px;font-family:system-ui">
<h1 style="font-size:18px;margin:0 0 14px">Набор значков (28) · ${dark ? 'тёмная' : 'светлая'}</h1>
<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:12px">${Object.keys(labels).map((key) => `
  <div style="display:grid;justify-items:center;gap:8px;padding:14px;background:${cell};border-radius:12px;border:${focusKeys.has(key) ? 2 : 1}px solid ${focusKeys.has(key) ? hi : border};color:${ink}">
    <div style="display:flex;gap:14px;align-items:flex-end">${svg(glyphs[key], 24)}${svg(glyphs[key], 64)}</div>
    <div style="font-size:12px;text-align:center;color:${fg};font-weight:${focusKeys.has(key) ? 600 : 400}">${labels[key]}</div>
  </div>`).join('')}
</div></section>`
}

const sheetHtml = `<!DOCTYPE html><html><head><meta charset="utf-8"/></head><body style="margin:0">${sheet('light')}${sheet('dark')}</body></html>`

const tmpZoom = '/tmp/icons-zoom-focus.html'
const tmpSheet = '/tmp/icons-sheet-focus.html'
await writeFile(tmpZoom, zoomHtml)
await writeFile(tmpSheet, sheetHtml)

const browser = await chromium.launch({ headless: true })
try {
  {
    const page = await browser.newPage({ viewport: { width: 780, height: 720 } })
    await page.goto('file://' + tmpZoom, { waitUntil: 'load' })
    const file = path.join(OUT, 'glyph-zoom.png')
    await page.screenshot({ path: file, fullPage: true })
    await copyFile(file, path.join(ART, 'glyph-zoom.png'))
    await copyFile(file, path.join(OUT, 'glyph-zoom-dental.png'))
    await copyFile(file, path.join(ART, 'glyph-zoom-dental.png'))
    console.log('ok glyph-zoom')
    await page.close()
  }
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1580 } })
    await page.goto('file://' + tmpSheet, { waitUntil: 'load' })
    const file = path.join(OUT, 'icon-set-sheet.png')
    await page.screenshot({ path: file, fullPage: true })
    await copyFile(file, path.join(ART, 'icon-set-sheet.png'))
    await copyFile(file, path.join(ART, 'icon-set-sheet-dental.png'))
    console.log('ok icon-set-sheet')
    await page.close()
  }
} finally {
  await browser.close()
}
