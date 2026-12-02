import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const css = readFileSync(new URL('../../../../docs/brand/tokens.css', import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')

type Block = { selectors: string[]; decls: Map<string, string> }

function parseBlocks(source: string): Block[] {
  return [...source.matchAll(/([^{}]+)\{([^}]*)\}/g)].map(match => {
    const selectorText = match[1] ?? ''
    const body = match[2] ?? ''
    const decls = new Map<string, string>()
    for (const raw of body.split(';')) {
      const at = raw.indexOf(':')
      if (at < 0) continue
      decls.set(raw.slice(0, at).trim(), raw.slice(at + 1).trim())
    }
    return { selectors: selectorText.split(',').map(s => s.trim()), decls }
  })
}

const blocks = parseBlocks(css)

const LIGHT_DARK = 'light-dark('

function pickScheme(value: string, scheme: 'light' | 'dark'): string {
  const start = value.indexOf(LIGHT_DARK)
  if (start < 0) return value
  const args: string[] = []
  let depth = 0
  let current = ''
  let i = start + LIGHT_DARK.length
  for (; i < value.length; i++) {
    const ch = value[i]!
    if (ch === '(') depth++
    if (ch === ')') {
      if (depth === 0) break
      depth--
    }
    if (ch === ',' && depth === 0) {
      args.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  args.push(current.trim())
  const chosen = scheme === 'light' ? args[0]! : args[1]!
  return pickScheme(value.slice(0, start) + chosen + value.slice(i + 1), scheme)
}

function contextResolver(selectors: string[], scheme: 'light' | 'dark') {
  const merged = new Map<string, string>()
  for (const block of blocks) {
    if (!block.selectors.some(s => selectors.includes(s))) continue
    for (const [name, value] of block.decls) merged.set(name, value)
  }
  const resolve = (name: string, depth = 0): string => {
    const declared = merged.get(name)
    if (declared === undefined) throw new Error(`undefined token ${name}`)
    if (depth > 10) throw new Error(`cycle at ${name}`)
    const raw = pickScheme(declared, scheme)
    return raw.replace(/var\((--[\w-]+)\)/g, (_, ref: string) => resolve(ref, depth + 1))
  }
  return resolve
}

const light = contextResolver([':root'], 'light')
const dark = contextResolver([':root', '[data-theme="dark"]'], 'dark')

const LIGHT_EXPECTED: Record<string, string> = {
  '--sc-bg-page': '#F6F4EF', '--sc-bg-surface': '#EEEBE4', '--sc-bg-elevated': '#FFFFFF', '--sc-bg-hover': '#EEEBE4', '--sc-bg-blue': '#E7EEFA',
  '--sc-bg-beige': '#EFE8DC', '--sc-bg-dark': '#17181A', '--sc-text': '#141516', '--sc-text-2': '#2B2D30',
  '--sc-text-3': '#6E7076', '--sc-text-4': '#A3A5AA', '--sc-border-subtle': '#ECECE8', '--sc-border': '#E3E3DF',
  '--sc-border-control': '#A3A5AA', '--sc-accent': '#266DF0', '--sc-accent-hover': '#1B4DB3', '--sc-accent-pressed': '#1B4DB3',
  '--sc-accent-soft': '#E9F0FE', '--sc-accent-text': '#2462D6', '--sc-on-accent': '#FFFFFF', '--sc-focus': '#266DF0',
  '--sc-danger': '#C8402B', '--sc-danger-hover': '#A83422', '--sc-danger-soft': '#FBECEA', '--sc-danger-text': '#C8402B',
  '--sc-warning': '#A86A00', '--sc-warning-soft': '#F8EEDC', '--sc-warning-text': '#A86A00',
  '--sc-success': '#16794A', '--sc-success-soft': '#E3EEE6', '--sc-success-text': '#16794A',
  '--sc-info': '#2F6DB5', '--sc-info-soft': '#E6EFFA', '--sc-info-text': '#265C9C',
  '--sc-st-new': '#7A8591', '--sc-st-new-bg': '#EEF0F2', '--sc-st-new-text': '#4F5964',
  '--sc-st-progress': '#4E7CA8', '--sc-st-progress-bg': '#E8EFF6', '--sc-st-progress-text': '#2F5D88',
  '--sc-st-review': '#C18A2B', '--sc-st-review-bg': '#FAF0DC', '--sc-st-review-text': '#7D5410',
  '--sc-st-done': '#2E9460', '--sc-st-done-bg': '#E3F3EA', '--sc-st-done-text': '#1D6F43',
  '--sc-st-overdue': '#C94A4A', '--sc-st-overdue-bg': '#FBEAEA', '--sc-st-overdue-text': '#A93232',
  '--sc-chart-1': '#266DF0', '--sc-chart-2': '#4E7CA8', '--sc-chart-3': '#C28A2E', '--sc-chart-4': '#9A6B9E', '--sc-chart-5': '#7A8590',
  '--sc-logo-sage': '#3F6B5C', '--sc-logo-terracotta': '#C4623A', '--sc-logo-dot': '#C4623A',
}

const DARK_EXPECTED: Record<string, string> = {
  '--sc-bg-page': '#16171A', '--sc-bg-surface': '#1C1D21', '--sc-bg-elevated': '#202125', '--sc-bg-hover': '#26272C',
  '--sc-text': '#ECECEE', '--sc-text-2': '#A1A1AA', '--sc-text-3': '#8B8A91', '--sc-text-4': '#A1A1AA',
  '--sc-border-subtle': '#26272C', '--sc-border': '#2C2D33', '--sc-border-control': '#6E6D74',
  '--sc-accent': '#266DF0', '--sc-accent-hover': '#1B4DB3', '--sc-accent-pressed': '#1B4DB3',
  '--sc-accent-soft': '#1F2A3D', '--sc-accent-text': '#9DB8F4', '--sc-on-accent': '#FFFFFF', '--sc-focus': '#266DF0',
  '--sc-danger': '#C8402B', '--sc-danger-hover': '#A83422', '--sc-danger-soft': '#2C1616', '--sc-danger-text': '#F28584',
  '--sc-warning': '#E8B04C', '--sc-warning-soft': '#2B2212', '--sc-warning-text': '#EDBE68',
  '--sc-success': '#3CC17A', '--sc-success-soft': '#12261B', '--sc-success-text': '#5ED394',
  '--sc-info': '#6FA8E8', '--sc-info-soft': '#14233A', '--sc-info-text': '#8DBBF0',
  '--sc-logo-sage': '#7FAE97', '--sc-logo-terracotta': '#E08A5E', '--sc-logo-dot': '#E08A5E',
  '--sc-st-new': '#9AA5B0', '--sc-st-new-bg': '#1F2327', '--sc-st-new-text': '#B4BEC8',
  '--sc-st-progress': '#7FA8D4', '--sc-st-progress-bg': '#16212E', '--sc-st-progress-text': '#9CBFE6',
  '--sc-st-review': '#E0AE5C', '--sc-st-review-bg': '#2A2213', '--sc-st-review-text': '#EBC27C',
  '--sc-st-done': '#4FC083', '--sc-st-done-bg': '#12261B', '--sc-st-done-text': '#6FD39D',
  '--sc-st-overdue': '#E5605F', '--sc-st-overdue-bg': '#2C1616', '--sc-st-overdue-text': '#F28584',
  '--sc-chart-1': '#9DB8F4', '--sc-chart-2': '#7FA8D4', '--sc-chart-3': '#E0AE5C', '--sc-chart-4': '#B891BC', '--sc-chart-5': '#9AA5B0',
}

describe('design tokens layers', () => {
  it('resolves every semantic light value to the documented color', () => {
    for (const [name, hex] of Object.entries(LIGHT_EXPECTED)) {
      expect(light(name).toUpperCase(), name).toBe(hex.toUpperCase())
    }
  })

  it('resolves every semantic dark value to the documented color', () => {
    for (const [name, hex] of Object.entries(DARK_EXPECTED)) {
      expect(dark(name).toUpperCase(), name).toBe(hex.toUpperCase())
    }
  })

  it('keeps raw color literals only in the primitive layer', () => {
    const literal = /#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\s*\(/
    for (const block of blocks) {
      for (const [name, value] of block.decls) {
        if (name.startsWith('--sc-p-')) continue
        expect(literal.test(value), `${name}: ${value}`).toBe(false)
      }
    }
  })

  it('defines the brand inputs and their dependents on the brand scope', () => {
    const scope = blocks.find(b => b.selectors.includes('[data-brand-scope]'))
    expect(scope).toBeDefined()
    for (const name of ['--sc-accent', '--sc-accent-hover', '--sc-accent-soft', '--sc-accent-text', '--sc-on-accent', '--sc-focus', '--sc-focus-ring']) {
      expect(scope!.decls.has(name), name).toBe(true)
    }
    expect(light('--sc-brand')).toBe('#266DF0')
    expect(light('--sc-brand-text')).toBe('#2462D6')
    expect(dark('--sc-brand-night')).toBe('#9DB8F4')
    expect(dark('--sc-brand-night-text')).toBe('#9DB8F4')
  })

  it('defines the type, space, z-index and motion scales', () => {
    const root = light
    for (const name of ['--sc-space-4', '--sc-fs-body', '--sc-fw-medium', '--sc-z-modal', '--sc-dur-base']) {
      expect(root(name), name).toBeTruthy()
    }
  })
})
