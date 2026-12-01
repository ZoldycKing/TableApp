/**
 * Аудит геометрии значков на сетке 24: замкнутые фигуры без хвостов и Z-хорд.
 *
 * Правило: если path заканчивается на Z, точка пера перед Z должна совпасть
 * со стартом субпути (ε). Иначе Z рисует короткую хорду — «лишнюю полоску»,
 * как у старого зуба сверху слева. Короткие отрезки-хвосты в начале/конце
 * открытого субпути тоже запрещены.
 */
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { APP_MARK_KEYS } from '@tableapp/schema/app-marks'
import { APP_GLYPHS } from './app-icon-glyphs'

const EPS = 0.15
const TAIL = 0.4

type Point = { x: number; y: number }

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function tokenize(d: string): string[] {
  return d
    .replace(/,/g, ' ')
    .replace(/([AaCcHhLlMmQqSsTtVvZz])/g, ' $1 ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
}

function nums(tokens: string[], from: number, count: number): { values: number[]; next: number } {
  const values: number[] = []
  let index = from
  while (values.length < count && index < tokens.length) {
    const value = Number(tokens[index])
    if (Number.isNaN(value)) break
    values.push(value)
    index += 1
  }
  return { values, next: index }
}

type Subpath = {
  start: Point
  end: Point
  closed: boolean
  segments: number[]
}

/** Разбор path: субпути, длины сегментов, замкнутость. */
function analyze(d: string): Subpath[] {
  const tokens = tokenize(d)
  const subpaths: Subpath[] = []
  let i = 0
  let pen: Point = { x: 0, y: 0 }
  let start: Point = { x: 0, y: 0 }
  let current: Subpath | null = null
  let prev: Point | null = null

  const pushSeg = (to: Point) => {
    if (!current || !prev) {
      prev = { ...to }
      pen = { ...to }
      return
    }
    const length = dist(prev, to)
    if (length > 1e-6) current.segments.push(length)
    prev = { ...to }
    pen = { ...to }
    current.end = { ...to }
  }

  while (i < tokens.length) {
    const command = tokens[i]!
    if (!/^[AaCcHhLlMmQqSsTtVvZz]$/.test(command)) {
      i += 1
      continue
    }
    i += 1
    const relative = command === command.toLowerCase()
    const kind = command.toUpperCase()

    if (kind === 'Z') {
      if (current) {
        const close = dist(pen, start)
        if (close > 1e-6) current.segments.push(close)
        current.closed = true
        current.end = { ...start }
        subpaths.push(current)
        current = null
      }
      pen = { ...start }
      prev = { ...start }
      continue
    }

    if (kind === 'M') {
      if (current) subpaths.push(current)
      const { values, next } = nums(tokens, i, 2)
      i = next
      if (values.length < 2) continue
      const point = {
        x: relative ? pen.x + values[0]! : values[0]!,
        y: relative ? pen.y + values[1]! : values[1]!,
      }
      start = { ...point }
      pen = { ...point }
      prev = { ...point }
      current = { start: { ...point }, end: { ...point }, closed: false, segments: [] }
      // Последующие пары у M — как L.
      while (true) {
        const more = nums(tokens, i, 2)
        if (more.values.length < 2) break
        i = more.next
        const nextPoint = {
          x: relative ? pen.x + more.values[0]! : more.values[0]!,
          y: relative ? pen.y + more.values[1]! : more.values[1]!,
        }
        pushSeg(nextPoint)
      }
      continue
    }

    if (!current) {
      current = { start: { ...pen }, end: { ...pen }, closed: false, segments: [] }
      start = { ...pen }
      prev = { ...pen }
    }

    if (kind === 'L') {
      while (true) {
        const { values, next } = nums(tokens, i, 2)
        if (values.length < 2) break
        i = next
        pushSeg({
          x: relative ? pen.x + values[0]! : values[0]!,
          y: relative ? pen.y + values[1]! : values[1]!,
        })
      }
      continue
    }

    if (kind === 'H') {
      while (true) {
        const { values, next } = nums(tokens, i, 1)
        if (values.length < 1) break
        i = next
        pushSeg({ x: relative ? pen.x + values[0]! : values[0]!, y: pen.y })
      }
      continue
    }

    if (kind === 'V') {
      while (true) {
        const { values, next } = nums(tokens, i, 1)
        if (values.length < 1) break
        i = next
        pushSeg({ x: pen.x, y: relative ? pen.y + values[0]! : values[0]! })
      }
      continue
    }

    if (kind === 'C') {
      while (true) {
        const { values, next } = nums(tokens, i, 6)
        if (values.length < 6) break
        i = next
        pushSeg({
          x: relative ? pen.x + values[4]! : values[4]!,
          y: relative ? pen.y + values[5]! : values[5]!,
        })
      }
      continue
    }

    if (kind === 'S' || kind === 'Q') {
      const need = kind === 'S' ? 4 : 4
      while (true) {
        const { values, next } = nums(tokens, i, need)
        if (values.length < need) break
        i = next
        pushSeg({
          x: relative ? pen.x + values[need - 2]! : values[need - 2]!,
          y: relative ? pen.y + values[need - 1]! : values[need - 1]!,
        })
      }
      continue
    }

    if (kind === 'T') {
      while (true) {
        const { values, next } = nums(tokens, i, 2)
        if (values.length < 2) break
        i = next
        pushSeg({
          x: relative ? pen.x + values[0]! : values[0]!,
          y: relative ? pen.y + values[1]! : values[1]!,
        })
      }
      continue
    }

    if (kind === 'A') {
      while (true) {
        const { values, next } = nums(tokens, i, 7)
        if (values.length < 7) break
        i = next
        pushSeg({
          x: relative ? pen.x + values[5]! : values[5]!,
          y: relative ? pen.y + values[6]! : values[6]!,
        })
      }
    }
  }

  if (current) subpaths.push(current)
  return subpaths
}

function pathAttributes(markup: string): string[] {
  return [...markup.matchAll(/\bd="([^"]+)"/g)].map((match) => match[1]!)
}

describe('аудит геометрии APP_GLYPHS', () => {
  it('у каждого ключа есть разметка, dental — один замкнутый path без Z-хорды', () => {
    expect(Object.keys(APP_GLYPHS).sort()).toEqual([...APP_MARK_KEYS].sort())
    const dental = pathAttributes(renderToStaticMarkup(APP_GLYPHS.dental))
    expect(dental).toHaveLength(1)
    expect(dental[0]!.trim().endsWith('Z') || dental[0]!.trim().endsWith('z')).toBe(true)
    const [subpath] = analyze(dental[0]!)
    expect(subpath?.closed).toBe(true)
    expect(dist(subpath!.start, subpath!.end)).toBeLessThan(EPS)
    // Регрессия: старый зуб закрывался Z-хордой (~2px) — сверху слева торчала полоска.
    const legacy =
      'M7 4.5c-2 0-3.5 1.6-3.5 3.8 0 2.2.8 3.6 1.6 5.2.6 1.2.9 3.5 1.3 6 .3 1.7 1.4 1.5 2 .2.4-1.4.8-2.8 1.6-2.8h1.9c.8 0 1.2 1.4 1.6 2.8.6 1.3 1.7 1.5 2-.2.4-2.5.7-4.8 1.3-6 .8-1.6 1.6-3 1.6-5.2 0-2.2-1.5-3.8-3.5-3.8-1.6 0-2.5.9-5 .9s-3.4-.9-5-.9Z'
    const [legacySub] = analyze(legacy)
    const legacyChord = legacySub?.segments[legacySub.segments.length - 1] ?? 0
    expect(legacySub?.closed).toBe(true)
    expect(legacyChord).toBeGreaterThan(TAIL)
  })

  it('замкнутые path заканчиваются Z без короткой Z-хорды; нет хвостов на концах', () => {
    const failures: string[] = []

    for (const mark of APP_MARK_KEYS) {
      const markup = renderToStaticMarkup(APP_GLYPHS[mark])
      const paths = pathAttributes(markup)
      paths.forEach((d, index) => {
        const trimmed = d.trim()
        const closedByZ = /[Zz]\s*$/.test(trimmed)
        const subpaths = analyze(d)

        subpaths.forEach((subpath, subIndex) => {
          const label = `${mark} path#${index} sub#${subIndex}`

          if (closedByZ || subpath.closed) {
            // Перо перед закрытием уже в старте — иначе Z рисует видимую хорду-полоску.
            if (dist(subpath.start, subpath.end) > EPS && !subpath.closed) {
              failures.push(`${label}: closed path end is ${dist(subpath.start, subpath.end).toFixed(2)} from start`)
            }
            // Последний сегмент после Z — это хорда; если она короткая, это хвост.
            const last = subpath.segments[subpath.segments.length - 1]
            if (subpath.closed && last !== undefined && last > 1e-6 && last < TAIL) {
              failures.push(`${label}: short Z-chord tail ${last.toFixed(2)}`)
            }
          }

          const first = subpath.segments[0]
          const last = subpath.segments[subpath.segments.length - 1]
          if (first !== undefined && first < TAIL && subpath.segments.some((length) => length >= TAIL)) {
            failures.push(`${label}: short leading tail ${first.toFixed(2)}`)
          }
          if (
            !subpath.closed
            && last !== undefined
            && last < TAIL
            && subpath.segments.length > 1
            && subpath.segments.some((length) => length >= TAIL)
          ) {
            failures.push(`${label}: short trailing tail ${last.toFixed(2)}`)
          }

          // Открытый субпуть, который почти замкнут — должен заканчиваться на Z.
          if (!subpath.closed && dist(subpath.start, subpath.end) < EPS && subpath.segments.length >= 2) {
            failures.push(`${label}: nearly closed but missing Z`)
          }
        })
      })
    }

    expect(failures, failures.join('\n')).toEqual([])
  })
})
