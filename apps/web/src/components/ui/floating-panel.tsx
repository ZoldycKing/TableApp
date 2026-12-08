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
/** Prefer shrinking below over flipping up when at least this much room remains. */
const MIN_SPACE = 160

export type FloatingPlacement = 'bottom' | 'top'
export type FloatingAlign = 'start' | 'end' | 'auto'

type Spot = { top: number; left: number; placement: FloatingPlacement; minWidth: number; maxHeight: number }

/**
 * Positions a portaled panel relative to an anchor: prefer below, shrink to fit,
 * and flip above only when the viewport really has no room under the trigger.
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
      const spaceBelow = Math.max(0, vh - trigger.bottom - GAP - EDGE)
      const spaceAbove = Math.max(0, trigger.top - GAP - EDGE)

      let placement: FloatingPlacement = preferred
      if (preferred === 'bottom') {
        // Stay below whenever there is usable room; flip only when the gap is tiny
        // and the opposite side actually has more space.
        if (spaceBelow < MIN_SPACE && spaceAbove > spaceBelow) placement = 'top'
      } else if (preferred === 'top') {
        if (spaceAbove < MIN_SPACE && spaceBelow > spaceAbove) placement = 'bottom'
      }

      const top = placement === 'bottom'
        ? trigger.bottom + GAP
        : Math.max(EDGE, trigger.top - GAP - Math.min(panelHeight || MIN_SPACE, spaceAbove))
      const maxHeight = Math.max(
        MIN_SPACE,
        placement === 'bottom' ? spaceBelow : Math.max(0, trigger.top - GAP - EDGE),
      )

      // Panel will be at least as wide as the trigger (minWidth) — position with that width.
      const width = Math.max(panelWidth, trigger.width)
      const preferEnd =
        align === 'end'
        || (align === 'auto' && (trigger.left + width > vw - EDGE || trigger.right > vw * 0.72))

      let left = preferEnd ? trigger.right - width : trigger.left
      left = Math.min(Math.max(left, EDGE), Math.max(vw - width - EDGE, EDGE))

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
