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

type Spot = { top: number; left: number; placement: FloatingPlacement; minWidth: number }

/**
 * Positions a portaled panel relative to an anchor: prefer below, flip above when
 * the viewport runs out of room, then clamp horizontally so nothing escapes the screen.
 * Same idea as shell `AccountMenu` — keeps overflow:auto table cells from clipping.
 */
export function useFloatingPanel(
  open: boolean,
  anchor: RefObject<HTMLElement | null>,
  preferred: FloatingPlacement = 'bottom',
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

      let left = trigger.left
      left = Math.min(Math.max(left, EDGE), Math.max(vw - floating.width - EDGE, EDGE))

      setSpot({ top, left, placement, minWidth: trigger.width })
    }

    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
    }
  }, [open, anchor, preferred])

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
