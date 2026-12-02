#!/usr/bin/env node
/**
 * Design regression guard for Scatta.
 *
 * Checks (apps/web by default):
 * - raw hex / rgb() / hsl() outside token allowlist files
 * - native <select>
 * - <input type="date|time|datetime-local">
 * - window.confirm / window.alert
 *
 * Modes:
 *   --full     scan the tree, print totals + top files (always exit 0 unless --fail)
 *   --ci       only lines added vs origin/main...HEAD (whole file for new files); exit 1 on any hit
 *   (default)  same as --ci when CI=true, else --full
 *
 * Options:
 *   --base <ref>   base for diff (default origin/main)
 *   --fail         non-zero exit even in --full when violations exist
 *   --json         machine-readable summary
 */

import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')
const WEB = join(ROOT, 'apps/web')

const TOKEN_ALLOWLIST = new Set([
  'docs/brand/tokens.css',
  'apps/web/src/app/globals.css',
  // Pins the expected resolved token values; the hex literals are the contract.
  'apps/web/src/lib/design-tokens.test.ts',
])

const COLOR_RE = /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/g
const SELECT_RE = /<\s*select\b/g
const DATE_INPUT_RE = /<\s*input\b[^>]*\btype\s*=\s*['"](?:date|time|datetime-local)['"]/gi
const DIALOG_RE = /\bwindow\s*\.\s*(confirm|alert)\s*\(/g
/** Tailwind raw white as surface — stays white in dark theme. Prefer bg-surface / tokens. */
const HARD_LIGHT_BG_RE = /\bbg-white\b/g
/** Light fill on active/selected/primary chrome — invisible text in dark. Prefer accent-soft / accent. */
const LIGHT_ACTIVE_BG_RE =
  /(?:aria-current|aria-pressed|aria-selected|\[data-active\]|\[data-on\]|\.primary\b|\.publishButton\b)[^{\n]{0,120}\{[^}]{0,240}?(?:background(?:-color)?\s*:\s*(?:#fff(?:fff)?\b|#ffffff\b|white\b|#[fF][0-9a-fA-F]{5}\b)|background:\s*var\(--(?:pn-elevated|v2-surface))/g

/**
 * `:root { color-scheme: light }` outside the token file wins over `[data-theme="dark"]`
 * (same specificity, later in the cascade). Native surfaces — dialogs, inputs, scrollbars —
 * then stay light in dark theme. Only docs/brand/tokens.css may set the root scheme.
 */
const ROOT_LIGHT_SCHEME_RE = /(?:^|[\s,}]):root\s*\{[^}]*\bcolor-scheme\s*:\s*light\b/g
/** Именованный белый фон (`background: white`) обходит COLOR_RE: в тёмной теме он остаётся белым. */
const NAMED_WHITE_SURFACE_RE = /\bbackground(?:-color)?\s*:\s*white\b/gi

const SCAN_EXT = new Set(['.css', '.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs'])
const IGNORE_DIR = new Set(['node_modules', '.next', 'dist', 'coverage', 'artifacts'])

const args = process.argv.slice(2)
const wantJson = args.includes('--json')
const wantFail = args.includes('--fail')
const baseIdx = args.indexOf('--base')
const baseRef = baseIdx >= 0 ? args[baseIdx + 1] : 'origin/main'
const mode = args.includes('--full')
  ? 'full'
  : args.includes('--ci') || process.env.CI === 'true'
    ? 'ci'
    : 'full'

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (IGNORE_DIR.has(name)) continue
    const full = join(dir, name)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else {
      const ext = name.slice(name.lastIndexOf('.'))
      if (SCAN_EXT.has(ext)) out.push(full)
    }
  }
  return out
}

function rel(file) {
  return relative(ROOT, file).replaceAll('\\', '/')
}

function isAllowlisted(fileRel) {
  return TOKEN_ALLOWLIST.has(fileRel)
}

function lineOf(source, index) {
  return source.slice(0, index).split(/\n/).length
}

function collectFromText(fileRel, source) {
  const hits = []
  if (!isAllowlisted(fileRel)) {
    for (const match of source.matchAll(COLOR_RE)) {
      hits.push({ rule: 'no-raw-color', line: lineOf(source, match.index), snippet: match[0].slice(0, 40) })
    }
  }
  if (/\.(tsx|jsx|ts|js)$/.test(fileRel)) {
    for (const match of source.matchAll(SELECT_RE)) {
      hits.push({ rule: 'no-native-select', line: lineOf(source, match.index), snippet: '<select' })
    }
    for (const match of source.matchAll(DATE_INPUT_RE)) {
      hits.push({ rule: 'no-native-date-input', line: lineOf(source, match.index), snippet: match[0].slice(0, 60).replace(/\s+/g, ' ') })
    }
    for (const match of source.matchAll(DIALOG_RE)) {
      hits.push({ rule: 'no-window-dialog', line: lineOf(source, match.index), snippet: `window.${match[1]}(` })
    }
    // Marketing pages can keep light-only chrome; cabinet/builder must theme.
    if (!fileRel.includes('/marketing/')) {
      for (const match of source.matchAll(HARD_LIGHT_BG_RE)) {
        hits.push({ rule: 'no-hardcoded-light-surface', line: lineOf(source, match.index), snippet: 'bg-white' })
      }
    }
  }
  if (fileRel !== 'docs/brand/tokens.css' && /\.css$/.test(fileRel)) {
    for (const match of source.matchAll(ROOT_LIGHT_SCHEME_RE)) {
      hits.push({ rule: 'no-root-light-scheme', line: lineOf(source, match.index), snippet: ':root { color-scheme: light }' })
    }
  }
  if (!fileRel.includes('/marketing/') && /\.css$/.test(fileRel)) {
    for (const match of source.matchAll(NAMED_WHITE_SURFACE_RE)) {
      hits.push({ rule: 'no-white-surface', line: lineOf(source, match.index), snippet: match[0].slice(0, 40) })
    }
  }
  if (!fileRel.includes('/marketing/') && /\.(css|module\.css|tsx|jsx)$/.test(fileRel)) {
    for (const match of source.matchAll(LIGHT_ACTIVE_BG_RE)) {
      hits.push({
        rule: 'no-light-active-surface',
        line: lineOf(source, match.index),
        snippet: match[0].replace(/\s+/g, ' ').slice(0, 72),
      })
    }
  }
  return hits
}

/** Legacy rules already dense in the tree — only block CI when newly introduced on a line. */
const LEGACY_CI_RULES = new Set(['no-raw-color', 'no-native-select', 'no-native-date-input', 'no-window-dialog'])

function rulesInText(fileRel, text) {
  return new Set(collectFromText(fileRel, text).map(hit => hit.rule))
}

/**
 * Returns Map<fileAbs, { lines: Set<lineNo>|null, carry: Map<lineNo, Set<rule>> }>.
 * `lines === null` means scan the whole file (new files). Modified files are limited
 * to added lines; `carry` lists legacy rules already present on the replaced line so
 * token-only edits (bg-white → bg-surface) do not re-fail no-raw-color / no-native-select.
 */
function changedFiles() {
  try {
    execFileSync('git', ['rev-parse', '--verify', baseRef], { cwd: ROOT, stdio: 'ignore' })
  } catch {
    execFileSync('git', ['fetch', '--no-tags', '--depth=1', 'origin', 'main'], { cwd: ROOT, stdio: 'ignore' })
  }
  const out = execFileSync('git', ['diff', '-U0', '--diff-filter=ACMR', `${baseRef}...HEAD`], {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  const result = new Map()
  let current = null
  let newFile = false
  let lineNo = 0
  let pendingRemoved = []
  for (const line of out.split('\n')) {
    if (line.startsWith('diff --git ')) {
      current = null
      newFile = false
      pendingRemoved = []
      continue
    }
    if (line.startsWith('new file mode')) {
      newFile = true
      continue
    }
    if (line.startsWith('+++ ')) {
      const path = line.slice(4).replace(/^b\//, '').trim()
      if (path === '/dev/null' || !path.startsWith('apps/web/') || !SCAN_EXT.has(path.slice(path.lastIndexOf('.')))) {
        current = null
        continue
      }
      current = join(ROOT, path)
      result.set(current, { lines: newFile ? null : new Set(), carry: new Map() })
      pendingRemoved = []
      continue
    }
    const hunk = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/)
    if (hunk) {
      lineNo = Number(hunk[1])
      pendingRemoved = []
      if (current && result.get(current)) result.get(current)._blockCarry = null
      continue
    }
    if (!current) continue
    const entry = result.get(current)
    if (!entry || entry.lines === null) continue
    if (line.startsWith('-') && !line.startsWith('---')) {
      pendingRemoved.push(line.slice(1))
      continue
    }
    if (line.startsWith('+') && !line.startsWith('+++')) {
      entry.lines.add(lineNo)
      if (pendingRemoved.length) {
        const fileRel = rel(current)
        const carried = new Set()
        for (const removed of pendingRemoved) {
          for (const rule of rulesInText(fileRel, removed)) {
            if (LEGACY_CI_RULES.has(rule)) carried.add(rule)
          }
        }
        // Apply to this and following + lines in the same replace block.
        if (carried.size) entry.carry.set(lineNo, carried)
        entry._blockCarry = carried
        pendingRemoved = []
      } else if (entry._blockCarry?.size) {
        entry.carry.set(lineNo, new Set(entry._blockCarry))
      }
      lineNo += 1
      continue
    }
    // Any other hunk line ends the current replace block.
    if (entry) entry._blockCarry = null
  }
  return new Map([...result].filter(([file]) => existsSync(file)))
}

function scanFiles(targets) {
  const byFile = new Map()
  for (const [file, meta] of targets) {
    const fileRel = rel(file)
    let source
    try {
      source = readFileSync(file, 'utf8')
    } catch {
      continue
    }
    // `lines: null` means "new file — scan whole file". Do not fall back to `meta`
    // itself (`null ?? meta` would make `.has` throw on the entry object).
    const lines = meta && typeof meta === 'object' && 'lines' in meta ? meta.lines : meta
    const carry = meta?.carry instanceof Map ? meta.carry : new Map()
    const hits = collectFromText(fileRel, source).filter(hit => {
      if (lines instanceof Set && !lines.has(hit.line)) return false
      if (LEGACY_CI_RULES.has(hit.rule) && carry.get(hit.line)?.has(hit.rule)) return false
      return true
    })
    if (hits.length) byFile.set(fileRel, hits)
  }
  return byFile
}

function summarize(byFile) {
  const byRule = {}
  let total = 0
  const top = []
  for (const [file, hits] of byFile) {
    total += hits.length
    top.push({ file, count: hits.length })
    for (const hit of hits) byRule[hit.rule] = (byRule[hit.rule] || 0) + 1
  }
  top.sort((a, b) => b.count - a.count)
  return { total, byRule, top, files: byFile.size }
}

const targets = mode === 'ci' ? changedFiles() : new Map(walk(WEB).map(file => [file, null]))
const files = [...targets.keys()]
const byFile = scanFiles(targets)
const summary = summarize(byFile)

if (wantJson) {
  console.log(JSON.stringify({ mode, baseRef, scanned: files.length, ...summary, details: Object.fromEntries(byFile) }, null, 2))
} else {
  console.log(`design-guard (${mode}) · scanned ${files.length} files · violations ${summary.total}`)
  if (Object.keys(summary.byRule).length) {
    console.log('by rule:')
    for (const [rule, count] of Object.entries(summary.byRule).sort((a, b) => b[1] - a[1])) {
      console.log(`  ${rule}: ${count}`)
    }
  }
  if (summary.top.length) {
    console.log('top files:')
    for (const row of summary.top.slice(0, 15)) {
      console.log(`  ${row.count.toString().padStart(4)}  ${row.file}`)
    }
  }
  if (mode === 'ci' && summary.total) {
    console.log('\nnew/changed violations:')
    for (const [file, hits] of byFile) {
      for (const hit of hits.slice(0, 20)) {
        console.log(`  ${file}:${hit.line}  ${hit.rule}  ${hit.snippet}`)
      }
    }
  }
  if (mode === 'ci' && files.length === 0) {
    console.log('(no changed apps/web source files vs', baseRef + ')')
  }
}

const shouldFail = mode === 'ci' ? summary.total > 0 : wantFail && summary.total > 0
process.exit(shouldFail ? 1 : 0)
