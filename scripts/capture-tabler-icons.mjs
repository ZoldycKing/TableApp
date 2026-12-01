/**
 * Скриншоты набора Tabler app marks:
 * - icon-set-sheet light / dark
 * - accents sheet (4–5 цветов оформления)
 * - picker 1440 / 390 (статический макет пикера)
 * - apps list 1440 с разными accent
 */
import { chromium } from 'playwright'
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises'
import path from 'node:path'

const OUT = '/opt/cursor/artifacts'
const ART = '/agent/repos/TableApp/artifacts/app-icons-tabler'
const GLYPHS = '/agent/repos/TableApp/apps/web/src/components/ui/app-icon-glyphs.tsx'

await mkdir(OUT, { recursive: true })
await mkdir(ART, { recursive: true })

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

const accents = [
  { id: 'green', name: 'Зелёный', soft: '#E8F0EC', text: '#3F6B5C' },
  { id: 'rose', name: 'Малиновый', soft: '#F8EAED', text: '#9E4358' },
  { id: 'amber', name: 'Янтарный', soft: '#F5EFE3', text: '#855D24' },
  { id: 'cyan', name: 'Голубой', soft: '#E6F1F4', text: '#2C6B7A' },
  { id: 'violet', name: 'Фиолетовый', soft: '#F0EBF6', text: '#70529A' },
]

const source = await readFile(GLYPHS, 'utf8')
const glyphs = extractAll(source)
const keys = Object.keys(labels)
if (keys.length !== 28) throw new Error(`expected 28, got ${keys.length}`)

function tile(markup, soft, text, size = 48) {
  const glyph = Math.round(size * 0.58)
  return `<span class="tile" style="--tile:${size}px;background:${soft};color:${text}">
    <svg width="${glyph}" height="${glyph}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>
  </span>`
}

const sheetCss = `
*{box-sizing:border-box}
body{margin:0;font-family:ui-sans-serif,system-ui,sans-serif;padding:28px 32px 40px}
h1{font-size:20px;margin:0 0 6px;font-weight:650}
.sub{margin:0 0 22px;font-size:13px;color:var(--muted)}
.grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:14px 12px}
.cell{display:grid;justify-items:center;gap:8px}
.cap{font-size:11px;text-align:center;color:var(--muted);line-height:1.25}
.tile{display:inline-grid;place-items:center;width:var(--tile);height:var(--tile);border-radius:calc(var(--tile)*0.3)}
.section{margin-top:28px}
.section h2{font-size:15px;margin:0 0 12px;font-weight:600}
.row{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-start}
.accentCol{display:grid;gap:10px;justify-items:center}
.accentCol .name{font-size:12px;color:var(--muted)}
.list{display:grid;gap:10px;max-width:720px}
.card{display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:14px;border:1px solid var(--border);background:var(--elev)}
.card .meta{display:grid;gap:2px}
.card .meta b{font-size:14px;font-weight:600}
.card .meta span{font-size:12px;color:var(--muted)}
.picker{border:1px solid var(--border);border-radius:16px;background:var(--elev);padding:16px;max-width:880px}
.picker .search{height:40px;border-radius:10px;border:1px solid var(--border);padding:0 12px;display:flex;align-items:center;color:var(--muted);font-size:13px;margin-bottom:14px;background:var(--page)}
.picker .opts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.opt{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;border:1px solid var(--border);background:var(--page)}
.opt.sel{border-color:var(--text);box-shadow:inset 0 0 0 1px var(--text)}
.opt span{font-size:13px}
.swatches{display:flex;gap:8px;margin:0 0 16px}
.swatch{width:28px;height:28px;border-radius:999px;border:2px solid transparent}
.swatch.on{outline:2px solid var(--text);outline-offset:2px}
`

function themeVars(dark) {
  return dark
    ? `--page:#16171A;--elev:#202125;--border:#2E3036;--text:#E8E6E1;--muted:#A3A5AA;--soft:#1F2A3D;--ink:#9DB8F4`
    : `--page:#F6F4EF;--elev:#FFFFFF;--border:#E3E3DF;--text:#141516;--muted:#6E6D74;--soft:#E9F0FE;--ink:#2462D6`
}

function sheetHtml(dark) {
  const v = themeVars(dark)
  const cells = keys.map((k) => {
    const soft = dark ? 'color-mix(in srgb, #9DB8F4 18%, #202125)' : 'var(--soft)'
    const text = dark ? 'color-mix(in srgb, #9DB8F4 58%, white)' : 'var(--ink)'
    return `<div class="cell">${tile(glyphs[k], soft, text, 48)}<div class="cap">${labels[k]}<br/><code>${k}</code></div></div>`
  }).join('')
  return `<!DOCTYPE html><html data-theme="${dark ? 'dark' : 'light'}"><head><meta charset="utf-8"/><style>
${sheetCss}
body{background:var(--page);color:var(--text);${v}}
code{font-size:10px;opacity:.75}
</style></head><body>
<h1>Tabler Icons · 28 значков приложений</h1>
<p class="sub">${dark ? 'Тёмная тема' : 'Светлая тема'} · outline MIT · stroke 2/24 · currentColor</p>
<div class="grid">${cells}</div>
</body></html>`
}

function accentsHtml() {
  const cols = accents.map((a) => {
    const sample = ['shop', 'dental', 'finance', 'clothes', 'cafe'].map((k) =>
      `<div class="cell">${tile(glyphs[k], a.soft, a.text, 40)}<div class="cap">${labels[k]}</div></div>`
    ).join('')
    return `<div class="accentCol"><div class="name">${a.name}</div><div class="row">${sample}</div></div>`
  }).join('')
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
${sheetCss}
body{background:#F6F4EF;color:#141516;${themeVars(false)}}
</style></head><body>
<h1>Иконки в цветах оформления</h1>
<p class="sub">Один и тот же Tabler-глиф красится в accent бизнеса; фон плитки — soft tint</p>
<div class="section"><div class="row" style="gap:28px;align-items:flex-start">${cols}</div></div>
</body></html>`
}

function pickerHtml(width) {
  const opts = ['shop', 'flowers', 'cafe', 'salon', 'barber', 'fitness', 'medical', 'dental']
    .map((k, i) => `<div class="opt${i === 2 ? ' sel' : ''}">${tile(glyphs[k], accents[0].soft, accents[0].text, 36)}<span>${labels[k]}</span></div>`)
    .join('')
  const sw = accents.map((a, i) =>
    `<button class="swatch${i === 0 ? ' on' : ''}" style="background:${a.text}" title="${a.name}"></button>`
  ).join('')
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
${sheetCss}
body{background:#F6F4EF;color:#141516;${themeVars(false)};padding:24px}
.frame{width:${width}px;margin:0 auto}
</style></head><body>
<div class="frame">
  <h1>Пикер значка · ${width}px</h1>
  <p class="sub">Смена цвета оформления сразу перекрашивает иконку (live preview)</p>
  <div class="swatches">${sw}</div>
  <div class="picker">
    <div class="search">Найти значок</div>
    <div class="opts">${opts}</div>
  </div>
</div>
</body></html>`
}

function appsListHtml() {
  const apps = [
    { name: 'Цветочный дом', mark: 'flowers', accent: accents[0] },
    { name: 'Кофе на углу', mark: 'cafe', accent: accents[1] },
    { name: 'Клиника Улыбка', mark: 'dental', accent: accents[2] },
    { name: 'Автосервис Север', mark: 'car', accent: accents[3] },
    { name: 'Студия кроя', mark: 'clothes', accent: accents[4] },
    { name: 'Склад №3', mark: 'warehouse', accent: accents[0] },
  ]
  const cards = apps.map((a) =>
    `<div class="card">${tile(glyphs[a.mark], a.accent.soft, a.accent.text, 40)}
      <div class="meta"><b>${a.name}</b><span>${labels[a.mark]} · ${a.accent.name}</span></div>
    </div>`
  ).join('')
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><style>
${sheetCss}
body{background:#F6F4EF;color:#141516;${themeVars(false)}}
</style></head><body>
<h1>Список приложений · 1440</h1>
<p class="sub">Каждый бизнес со своим accent: плитка soft + знак brand-text</p>
<div class="list">${cards}</div>
</body></html>`
}

const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

async function shot(html, file, width = 1440, height = 900) {
  await page.setViewportSize({ width, height })
  await page.setContent(html, { waitUntil: 'load' })
  const dest = path.join(ART, file)
  const abs = path.join(OUT, file)
  await page.screenshot({ path: abs, fullPage: true })
  await copyFile(abs, dest)
  console.log('wrote', file)
}

await shot(sheetHtml(false), 'icon-set-sheet-light.png', 1440, 900)
await shot(sheetHtml(true), 'icon-set-sheet-dark.png', 1440, 900)
await shot(accentsHtml(), 'icon-accents-sheet.png', 1440, 700)
await shot(pickerHtml(1440), 'picker-1440.png', 1480, 900)
await shot(pickerHtml(390), 'picker-390.png', 430, 820)
await shot(appsListHtml(), 'apps-list-1440.png', 1440, 700)

const report = {
  glyphs: keys.length,
  files: [
    'icon-set-sheet-light.png',
    'icon-set-sheet-dark.png',
    'icon-accents-sheet.png',
    'picker-1440.png',
    'picker-390.png',
    'apps-list-1440.png',
  ],
  mapping: Object.fromEntries(keys.map((k) => [k, labels[k]])),
  source: 'Tabler Icons MIT outline, vendored paths',
}
await writeFile(path.join(ART, 'capture-report.json'), JSON.stringify(report, null, 2))
await writeFile(path.join(OUT, 'capture-report.json'), JSON.stringify(report, null, 2))
await browser.close()
console.log('done', report.files.length)
