#!/usr/bin/env node
/**
 * Scatta full UI audit runner (audit-only).
 * GATE: do not launch a full crawl until #123 is merged and the operator confirms.
 *
 * Usage:
 *   node scripts/ui-audit/run.mjs --list
 *   node scripts/ui-audit/run.mjs --area marketing
 *   BASE_URL=http://127.0.0.1:3917 node scripts/ui-audit/run.mjs
 */
import { chromium } from 'playwright'
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import {
  RUNTIME_TARGETS,
  SHOT_ROUTES,
  STATIC_ROUTES,
  VIEWPORTS,
  builderRoutesFromEnv,
} from './routes.mjs'
import {
  attachCollectors,
  collectorsToIssues,
  runAxe,
  runDomChecks,
} from './checks.mjs'
import { writeContactSheet } from './contact-sheet.mjs'

const BASE = process.env.BASE_URL || 'http://127.0.0.1:3917'
const OUT = join(process.cwd(), 'artifacts/ui-audit')
const ART = '/opt/cursor/artifacts'
const args = new Set(process.argv.slice(2))
const areaFilter = (() => {
  const i = process.argv.indexOf('--area')
  return i >= 0 ? process.argv[i + 1] : null
})()
const LIST_ONLY = args.has('--list')
const DRY = args.has('--dry-run')
/** Explicit confirm required for full product crawl (prep default). */
const CONFIRMED = args.has('--confirmed') || process.env.UI_AUDIT_CONFIRMED === '1'

function rewrite(url) {
  return String(url || '').replace(/http:\/\/127\.0\.0\.1:\d+/, BASE)
}

function cookieParts(raw) {
  const [name, ...rest] = String(raw).split('=')
  return { name, value: rest.join('=') }
}

function loadFixture(path) {
  if (!path || !existsSync(path)) return null
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function expandRuntimeRoutes() {
  const routes = []
  for (const target of RUNTIME_TARGETS) {
    const fixture = loadFixture(target.fixture)
    if (!fixture) {
      routes.push({
        area: target.area,
        id: `${target.templateId}-fixture-missing`,
        skip: true,
        reason: `missing fixture ${target.fixture}`,
      })
      continue
    }
    const pushPages = (pages, { client = false, auth = 'owner' } = {}) => {
      for (const page of pages) {
        const raw = fixture[page.urlKey]
        if (!raw) continue
        routes.push({
          area: target.area,
          id: page.id,
          path: rewrite(raw),
          absolute: true,
          auth,
          client,
          cookie: client ? fixture.clientCookie : fixture.ownerCookie,
        })
      }
    }
    pushPages(target.ownerPages || [], { auth: 'owner' })
    pushPages(target.clientPages || [], { auth: 'client', client: true })
    pushPages(target.storefrontPages || [], { auth: 'none', client: false })
  }
  return routes
}

function allRoutes() {
  const shot = SHOT_ROUTES.map(r => ({ ...r, auth: 'none' }))
  const runtime = expandRuntimeRoutes()
  const builder = builderRoutesFromEnv()
  return [...STATIC_ROUTES, ...builder, ...shot, ...runtime]
    .filter(r => !areaFilter || r.area === areaFilter || r.area?.startsWith(areaFilter))
}

function severityRank(s) {
  return s === 'blocker' ? 0 : s === 'major' ? 1 : 2
}

function renderReport(issues, meta) {
  const byArea = new Map()
  for (const issue of issues) {
    if (!byArea.has(issue.area)) byArea.set(issue.area, [])
    byArea.get(issue.area).push(issue)
  }
  const counts = { blocker: 0, major: 0, minor: 0 }
  for (const issue of issues) counts[issue.severity] = (counts[issue.severity] || 0) + 1

  const lines = []
  lines.push('# Scatta UI audit report')
  lines.push('')
  lines.push(`Generated: ${meta.generatedAt}`)
  lines.push(`Base: ${BASE}`)
  lines.push(`HEAD note: ${meta.headNote}`)
  lines.push('')
  lines.push(`## Counts`)
  lines.push(`- blocker: **${counts.blocker}**`)
  lines.push(`- major: **${counts.major}**`)
  lines.push(`- minor: **${counts.minor}**`)
  lines.push(`- total: **${issues.length}**`)
  lines.push('')
  lines.push('## Proposed fix order (1–2 areas per PR)')
  lines.push('')
  const areaScores = [...byArea.entries()].map(([area, list]) => {
    const score = list.reduce((acc, i) => acc + (i.severity === 'blocker' ? 100 : i.severity === 'major' ? 10 : 1), 0)
    return { area, score, blockers: list.filter(i => i.severity === 'blocker').length, majors: list.filter(i => i.severity === 'major').length }
  }).sort((a, b) => b.score - a.score)
  let pr = 1
  for (let i = 0; i < areaScores.length; i += 2) {
    const batch = areaScores.slice(i, i + 2).map(x => x.area)
    lines.push(`${pr}. ${batch.join(' + ')}`)
    pr += 1
  }
  if (!areaScores.length) lines.push('1. (no issues)')
  lines.push('')

  for (const [area, list] of [...byArea.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    lines.push(`## ${area}`)
    lines.push('')
    const sorted = [...list].sort((a, b) => severityRank(a.severity) - severityRank(b.severity) || a.page.localeCompare(b.page))
    for (const issue of sorted) {
      lines.push(`- **${issue.severity}** · \`${issue.page}\` · ${issue.viewport} · ${issue.check}: ${issue.detail}${issue.screenshot ? ` · shot \`${issue.screenshot}\`` : ''}`)
    }
    lines.push('')
  }
  return { markdown: lines.join('\n'), counts }
}

async function settle(page, ms = 500) {
  await page.waitForTimeout(ms)
}

async function gotoReady(page, url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 })
  await settle(page, 800)
  await page.waitForLoadState('networkidle', { timeout: 12000 }).catch(() => {})
  await settle(page, 400)
}

async function maybeValidation(page, route) {
  if (!route.states?.includes('validation')) return
  const submit = page.locator('button[type="submit"], button:has-text("Войти"), button:has-text("Создать"), button:has-text("Отправить")').first()
  if (await submit.count()) {
    await submit.click({ timeout: 3000 }).catch(() => {})
    await settle(page, 600)
  }
}

async function auditOne(browser, route, viewport, ownerCookie) {
  const issues = []
  const shotName = `audit-${route.area}-${route.id}-${viewport.id}`
  const shotFile = `${shotName}.png`
  const shotPath = join(OUT, shotFile)

  if (route.skip) {
    issues.push({
      area: route.area,
      page: route.id,
      viewport: viewport.id,
      check: 'skipped',
      severity: 'minor',
      detail: route.reason || 'skipped',
      screenshot: null,
    })
    return { issues, shotPath: null, shotFile: null }
  }

  const ctx = await browser.newContext({
    colorScheme: 'light',
    locale: 'ru-RU',
    viewport: { width: viewport.width, height: viewport.height },
  })
  const cookieRaw = route.cookie || (route.auth === 'owner' ? ownerCookie : null)
  if (cookieRaw) {
    const { name, value } = cookieParts(cookieRaw)
    await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }])
  }
  const page = await ctx.newPage()
  const collectors = attachCollectors(page)
  const url = route.absolute ? route.path : `${BASE}${route.path}`
  try {
    await gotoReady(page, url)
    await maybeValidation(page, route)
    const domIssues = await runDomChecks(page, { client: Boolean(route.client), viewportId: viewport.id })
    const axeIssues = await runAxe(page)
    const netIssues = collectorsToIssues(collectors)
    await page.screenshot({ path: shotPath, fullPage: false })
    if (existsSync(ART)) {
      try { copyFileSync(shotPath, join(ART, shotFile)) } catch { /* ignore */ }
    }
    for (const issue of [...domIssues, ...axeIssues, ...netIssues]) {
      issues.push({
        area: route.area,
        page: route.id,
        viewport: viewport.id,
        screenshot: shotFile,
        ...issue,
      })
    }
  } catch (err) {
    issues.push({
      area: route.area,
      page: route.id,
      viewport: viewport.id,
      check: 'navigation-error',
      severity: 'blocker',
      detail: String(err?.message || err).slice(0, 240),
      screenshot: existsSync(shotPath) ? shotFile : null,
    })
  } finally {
    await ctx.close()
  }
  return { issues, shotPath: existsSync(shotPath) ? shotPath : null, shotFile }
}

async function main() {
  const routes = allRoutes()
  if (LIST_ONLY) {
    for (const r of routes) {
      console.log(`${r.area}\t${r.id}\t${r.skip ? 'SKIP ' + r.reason : (r.path || '')}\tclient=${Boolean(r.client)}`)
    }
    console.log(`\n${routes.length} routes × ${VIEWPORTS.length} viewports`)
    return
  }

  if (!CONFIRMED) {
    console.error(`UI audit harness is prepared but gated.
Pass --confirmed (or UI_AUDIT_CONFIRMED=1) only after #123 is merged and you are told to start.
Use --list to print the route matrix. Refusing full crawl.`)
    console.error(`Routes ready: ${routes.length} × ${VIEWPORTS.length} viewports`)
    process.exit(2)
  }

  if (DRY) {
    console.log(`Dry run: would audit ${routes.length} routes × ${VIEWPORTS.length} viewports against ${BASE}`)
    return
  }

  mkdirSync(OUT, { recursive: true })
  if (existsSync(ART)) mkdirSync(ART, { recursive: true })

  const flower = loadFixture(process.env.FLOWER_FIXTURE || '/tmp/flower-pr6.json')
  const ownerCookie = flower?.ownerCookie || process.env.OWNER_COOKIE || null

  const browser = await chromium.launch({ headless: true })
  const allIssues = []
  const shotsByArea = new Map()

  try {
    for (const route of routes) {
      for (const viewport of VIEWPORTS) {
        console.log('audit', route.area, route.id, viewport.id)
        const result = await auditOne(browser, route, viewport, ownerCookie)
        allIssues.push(...result.issues)
        if (result.shotPath) {
          if (!shotsByArea.has(route.area)) shotsByArea.set(route.area, [])
          shotsByArea.get(route.area).push(result.shotPath)
        }
      }
    }
  } finally {
    await browser.close()
  }

  // Contact sheets per area (chunked)
  for (const [area, paths] of shotsByArea) {
    const chunkSize = 8
    for (let i = 0; i < paths.length; i += chunkSize) {
      const chunk = paths.slice(i, i + chunkSize)
      const sheet = join(OUT, `audit-${area}-sheet-${i / chunkSize}-${chunk.length}.png`)
      try {
        await writeContactSheet({
          paths: chunk,
          outPath: sheet,
          title: `${area}`,
          cols: 2,
        })
        if (existsSync(ART)) copyFileSync(sheet, join(ART, basenameSafe(sheet)))
        console.log('sheet', sheet)
      } catch (err) {
        console.warn('contact-sheet failed', area, err?.message || err)
      }
    }
  }

  const { markdown, counts } = renderReport(allIssues, {
    generatedAt: new Date().toISOString(),
    headNote: process.env.GIT_HEAD || 'local',
  })
  const reportPath = join(OUT, 'audit-report.md')
  writeFileSync(reportPath, markdown)
  if (existsSync(ART)) copyFileSync(reportPath, join(ART, 'audit-report.md'))
  writeFileSync(join(OUT, 'audit-issues.json'), JSON.stringify({ counts, issues: allIssues }, null, 2))

  console.log('\nREPORT', reportPath)
  console.log('COUNTS', counts)
}

function basenameSafe(p) {
  return p.split('/').pop()
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
