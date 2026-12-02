'use client'

import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

/**
 * Появление блока при прокрутке.
 * Наблюдатель дешевле обработчика скролла и сам отключается после срабатывания —
 * анимация должна играть один раз, а не дёргаться при каждом проходе.
 *
 * Уже видимые блоки не прячутся в pending: иначе staggered delay + 0.8s transition
 * оставляют карточки полупрозрачными при быстром скролле, якоре и скриншотах.
 * Если IntersectionObserver не успел — короткий fallback сразу делает блок видимым
 * без анимации (data-reveal-instant).
 */
export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const node = ref.current
    if (!node) return

    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    let fallback: number | undefined
    let done = false
    let observer: IntersectionObserver | undefined

    const show = (instant = false) => {
      if (done && !instant) return
      done = true
      window.clearTimeout(fallback)
      if (instant) {
        node.dataset.revealInstant = ''
        node.style.transitionDelay = '0ms'
      } else {
        delete node.dataset.revealInstant
        if (delay > 0) node.style.transitionDelay = `${delay}ms`
      }
      node.dataset.reveal = 'shown'
      observer?.disconnect()
    }

    if (media.matches || typeof IntersectionObserver === 'undefined') {
      show(true)
      return
    }

    const inViewAlready = () => {
      const rect = node.getBoundingClientRect()
      const viewH = window.innerHeight || document.documentElement.clientHeight
      return rect.bottom > 0 && rect.top < viewH
    }

    // Already on screen (direct load, anchor, short page): stay readable — no pending hide.
    if (inViewAlready()) {
      show(true)
      return
    }

    // Off-screen only: arm pending for scroll-in animation.
    node.dataset.reveal = 'pending'

    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || done) continue
          observer?.unobserve(entry.target)
          show(false)
        }
      },
      { rootMargin: '0px 0px 80px 0px', threshold: 0.01 },
    )

    observer.observe(node)

    // Safety: never leave the block invisible after a fast scroll / deep link.
    // Instant path skips the fade so mid-viewport content cannot stick at opacity:0.
    fallback = window.setTimeout(() => show(true), Math.max(900, delay + 500))

    const onMotionChange = () => {
      if (!media.matches) return
      show(true)
    }
    media.addEventListener('change', onMotionChange)

    return () => {
      observer?.disconnect()
      window.clearTimeout(fallback)
      media.removeEventListener('change', onMotionChange)
    }
  }, [delay])

  return (
    <div ref={ref} data-reveal="" className={className}>
      {children}
    </div>
  )
}
