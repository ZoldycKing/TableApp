/**
 * Build a simple vertical contact sheet from several PNG buffers/paths.
 * Uses Playwright page screenshot of an HTML collage (no extra image libs).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { chromium } from 'playwright'

export async function writeContactSheet({ paths, outPath, title = 'UI audit', cols = 2 }) {
  mkdirSync(join(outPath, '..'), { recursive: true })
  const items = paths.map(p => {
    const buf = readFileSync(p)
    const b64 = buf.toString('base64')
    return { name: basename(p), src: `data:image/png;base64,${b64}` }
  })
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
  body{margin:0;font:12px/1.3 ui-sans-serif,system-ui;background:#111;color:#eee}
  h1{font-size:16px;margin:12px 16px}
  .grid{display:grid;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:8px;padding:8px 16px 24px}
  figure{margin:0;background:#1a1a1a;border:1px solid #333}
  img{display:block;width:100%;height:auto}
  figcaption{padding:6px 8px;font-size:11px;color:#bbb;word-break:break-all}
  </style></head><body>
  <h1>${title} · ${items.length} frames</h1>
  <div class="grid">${items.map(it => `<figure><img src="${it.src}" alt=""/><figcaption>${it.name}</figcaption></figure>`).join('')}</div>
  </body></html>`

  const browser = await chromium.launch({ headless: true })
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'load' })
    await page.setViewportSize({ width: cols === 2 ? 1600 : 1200, height: 900 })
    // Grow to full content
    const height = await page.evaluate(() => document.documentElement.scrollHeight)
    await page.setViewportSize({ width: cols === 2 ? 1600 : 1200, height: Math.min(height + 20, 14000) })
    await page.screenshot({ path: outPath, fullPage: true })
  } finally {
    await browser.close()
  }
}
