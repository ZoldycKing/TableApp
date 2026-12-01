/**
 * Достаёт inner markup из Tabler outline SVG и пишет APP_GLYPHS.
 * Без runtime-зависимости: только нужные path'и.
 */
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const OUTLINE = '/tmp/tabler-icons/package/icons/outline'
const LICENSE_SRC = '/tmp/tabler-icons/package/LICENSE'
const MAP = {
  shop: 'building-store',
  flowers: 'flower',
  cafe: 'coffee',
  salon: 'scissors',
  barber: 'razor',
  fitness: 'barbell',
  medical: 'medical-cross',
  dental: 'dental',
  car: 'car',
  warehouse: 'building-warehouse',
  delivery: 'truck-delivery',
  orders: 'clipboard-list',
  clients: 'users',
  calendar: 'calendar-event',
  finance: 'wallet',
  tasks: 'checklist',
  realestate: 'home',
  education: 'school',
  events: 'ticket',
  tools: 'tool',
  animals: 'paw',
  clothes: 'shirt',
  devices: 'device-desktop',
  documents: 'file-text',
  projects: 'layout-kanban',
  factory: 'building-factory-2',
  rental: 'bike',
  general: 'apps',
}

function extractPaths(svg) {
  // Drop invisible hitbox; keep real geometry paths/circles/lines/rects/polylines.
  const parts = []
  const re = /<(path|circle|line|rect|polyline|polygon|ellipse)\b[^>]*\/?>/g
  let m
  while ((m = re.exec(svg))) {
    const tag = m[0]
    if (/d="M0 0h24v24H0z"/.test(tag)) continue
    if (/\bstroke="none"/.test(tag) && /\bfill="none"/.test(tag)) continue
    // Normalize: drop stroke/fill that fight currentColor; keep geometry attrs.
    let cleaned = tag
      .replace(/\s+(stroke|stroke-width|stroke-linecap|stroke-linejoin|fill)="[^"]*"/g, '')
      .replace(/\s{2,}/g, ' ')
      .replace(/ >/g, '>')
      .replace(/\bclass=/g, 'className=')
      .replace(/\bstroke-width=/g, 'strokeWidth=')
      .replace(/\bstroke-linecap=/g, 'strokeLinecap=')
      .replace(/\bstroke-linejoin=/g, 'strokeLinejoin=')
      .replace(/\bstroke-dasharray=/g, 'strokeDasharray=')
      .replace(/\bfill-rule=/g, 'fillRule=')
      .replace(/\bclip-rule=/g, 'clipRule=')
      .replace(/\bclip-path=/g, 'clipPath=')
    parts.push(cleaned)
  }
  return parts
}

const entries = []
for (const [key, file] of Object.entries(MAP)) {
  const svg = await readFile(path.join(OUTLINE, `${file}.svg`), 'utf8')
  const parts = extractPaths(svg)
  if (!parts.length) throw new Error(`no paths for ${key}`)
  entries.push({ key, file, parts })
  console.log(`${key} ← ${file} (${parts.length})`)
}

await mkdir('/agent/repos/TableApp/THIRD_PARTY_LICENSES', { recursive: true })
await mkdir('/agent/repos/TableApp/apps/web/src/components/ui/tabler', { recursive: true })
await copyFile(LICENSE_SRC, '/agent/repos/TableApp/THIRD_PARTY_LICENSES/TABLER_ICONS_LICENSE')
await copyFile(LICENSE_SRC, '/agent/repos/TableApp/apps/web/src/components/ui/tabler/LICENSE')

const notice = `Tabler Icons (https://tabler.io/icons)
Copyright (c) 2020-2025 Paweł Kuna / Tabler Icons contributors
Licensed under the MIT License — see TABLER_ICONS_LICENSE in this directory
and apps/web/src/components/ui/tabler/LICENSE.

This repository vendors selected outline SVG path data (28 glyphs) into
apps/web/src/components/ui/app-icon-glyphs.tsx. No @tabler/icons runtime
dependency is required.
`

await writeFile('/agent/repos/TableApp/THIRD_PARTY_LICENSES/README.md', notice)

const source = `import type { ReactElement } from 'react'
import type { AppMarkKey } from '@tableapp/schema/app-marks'

/*
 * Outline-глифы Tabler Icons (MIT), встроенные path'ами — без runtime-зависимости.
 * Стиль: stroke currentColor, caps/joins round, толщина из .appTile svg (~2/24).
 * Лицензия: THIRD_PARTY_LICENSES/TABLER_ICONS_LICENSE и ./tabler/LICENSE.
 *
 * Соответствие ключ → файл Tabler:
${Object.entries(MAP).map(([k, f]) => ` *   ${k} → ${f}.svg`).join('\n')}
 */
export const APP_GLYPHS: Record<AppMarkKey, ReactElement> = {
${entries
  .map(({ key, parts }) => {
    const body =
      parts.length === 1
        ? parts[0]
        : `<>\\n      ${parts.join('\\n      ')}\\n    </>`
    return `  ${key}: (\\n    ${body}\\n  ),`
  })
  .join('\\n')}
}
`.replace(/\\n/g, '\n')

await writeFile('/agent/repos/TableApp/apps/web/src/components/ui/app-icon-glyphs.tsx', source)
console.log('wrote', entries.length, 'glyphs')
