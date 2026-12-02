'use client'

import { useEffect, useRef, type RefObject } from 'react'

/** Close on outside pointer / Escape. Pass every mounted root (anchor + portaled panel). */
export function useDismiss(
  open: boolean,
  roots: RefObject<HTMLElement | null> | Array<RefObject<HTMLElement | null>>,
  close: () => void,
) {
  const rootsRef = useRef(roots)
  rootsRef.current = roots

  useEffect(() => {
    if (!open) return
    const outside = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return
      const list = Array.isArray(rootsRef.current) ? rootsRef.current : [rootsRef.current]
      if (list.some(root => root.current?.contains(event.target as Node))) return
      close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        close()
      }
    }
    // Attach after the opening pointer/click finishes so the same event that
    // opened the panel cannot immediately dismiss a freshly portaled list.
    const frame = window.requestAnimationFrame(() => {
      document.addEventListener('pointerdown', outside)
      document.addEventListener('keydown', escape)
    })
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open, close])
}
