'use client'

import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react'

const GAP = 6
const EDGE = 8

export type FloatingPlacement = 'bottom' | 'top'
export type FloatingAlign = 'start' | 'end' | 'auto'

type Spot = { top: number; left: number; placement: FloatingPlacement; minWidth: number; maxHeight: number }

/**
 * Positions a portaled panel relative to an anchor: prefer below, flip above when
 * the viewport runs out of room, then clamp horizontally so nothing escapes the screen.
 * Same idea as shell `AccountMenu` — keeps overflow:auto table cells from clipping.
 *
 * `align: 'auto'` picks end-align when the trigger sits near the right edge so the
 * last spreadsheet column keeps its menu inside the page.
 */
export function useFloatingPanel(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  preferred: FloatingPlacement = 'bottom',
  align: FloatingAlign = 'auto',
) {
  const panel = useRef<HTMLElement | null>(null)
  const [spot, setSpot] = useState<Spot | null>(null)

  useLayoutEffect(() => {
    if (!open) {
      setSpot(null)
      return
    }

    const place = () => {
      const trigger = anchor.current?.getBoundingClientRect()
      if (!trigger) return
      // Panel may not have laid out yet on the first open frame — fall back to the
      // trigger size so the list is queryable (not visibility:hidden) immediately.
      const floating = panel.current?.getBoundingClientRect()
      const panelHeight = floating && floating.height > 0 ? floating.height : 0
      const panelWidth = floating && floating.width > 0 ? floating.width : 0

      const vw = window.innerWidth
      const vh = window.innerHeight
      const above = trigger.top - panelHeight - GAP
      const below = trigger.bottom + GAP

      let placement: FloatingPlacement = preferred
      let top = preferred === 'top' ? above : below
      if (panelHeight > 0) {
        if (preferred === 'bottom' && below + panelHeight > vh - EDGE && above >= EDGE) {
          placement = 'top'
          top = above
        } else if (preferred === 'top' && above < EDGE && below + panelHeight <= vh - EDGE) {
          placement = 'bottom'
          top = below
        }
        top = Math.min(Math.max(top, EDGE), Math.max(vh - panelHeight - EDGE, EDGE))
      } else {
        top = preferred === 'top' ? Math.max(EDGE, trigger.top - GAP) : below
      }

      // Panel will be at least as wide as the trigger (minWidth) — position with that width.
      const width = Math.max(panelWidth, trigger.width)
      const preferEnd =
        align === 'end'
        || (align === 'auto' && (trigger.left + width > vw - EDGE || trigger.right > vw * 0.72))

      let left = preferEnd ? trigger.right - width : trigger.left
      left = Math.min(Math.max(left, EDGE), Math.max(vw - width - EDGE, EDGE))

      // Cap height to remaining viewport below `top` (panel grows downward).
      const maxHeight = Math.max(160, vh - top - 16)

      setSpot({ top, left, placement, minWidth: trigger.width, maxHeight })
    }

    place()
    // Second pass after minWidth is applied so flip/shift use the final size.
    const raf = window.requestAnimationFrame(place)
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, anchor, preferred, align])

  const style: CSSProperties = {
    position: 'fixed',
    top: spot?.top ?? 0,
    left: spot?.left ?? 0,
    minWidth: spot?.minWidth,
    maxHeight: spot?.maxHeight,
    zIndex: 80,
    // Stay queryable as soon as `open` is true. Waiting on the first measured
    // spot made CI flakes under load (RTL skips visibility:hidden nodes).
    visibility: open ? 'visible' : 'hidden',
  }

  return { panel, style, placement: spot?.placement ?? preferred, ready: Boolean(spot) }
}
