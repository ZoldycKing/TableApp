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

type Spot = { top: number; left: number; placement: FloatingPlacement; minWidth: number }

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
      const floating = panel.current?.getBoundingClientRect()
      if (!trigger || !floating) return

      const vw = window.innerWidth
      const vh = window.innerHeight
      const above = trigger.top - floating.height - GAP
      const below = trigger.bottom + GAP

      let placement: FloatingPlacement = preferred
      let top = preferred === 'top' ? above : below
      if (preferred === 'bottom' && below + floating.height > vh - EDGE && above >= EDGE) {
        placement = 'top'
        top = above
      } else if (preferred === 'top' && above < EDGE && below + floating.height <= vh - EDGE) {
        placement = 'bottom'
        top = below
      }
      top = Math.min(Math.max(top, EDGE), Math.max(vh - floating.height - EDGE, EDGE))

      // Panel will be at least as wide as the trigger (minWidth) — position with that width.
      const width = Math.max(floating.width, trigger.width)
      const preferEnd =
        align === 'end'
        || (align === 'auto' && (trigger.left + width > vw - EDGE || trigger.right > vw * 0.72))

      let left = preferEnd ? trigger.right - width : trigger.left
      left = Math.min(Math.max(left, EDGE), Math.max(vw - width - EDGE, EDGE))

      setSpot({ top, left, placement, minWidth: trigger.width })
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
    zIndex: 80,
    // Measure off-screen first paint without a flash in the corner.
    visibility: spot ? 'visible' : 'hidden',
  }

  return { panel, style, placement: spot?.placement ?? preferred, ready: Boolean(spot) }
}
