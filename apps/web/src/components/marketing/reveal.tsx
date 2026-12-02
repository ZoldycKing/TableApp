'use client'

import type { ReactNode } from 'react'
import { useEffect, useRef } from 'react'

/**
 * Появление блока при прокрутке.
 * Наблюдатель дешевле обработчика скролла и сам отключается после срабатывания —
 * анимация должна играть один раз, а не дёргаться при каждом проходе.
 *
 * Если блок так и не попал в зону наблюдения (быстрый скролл, якорь, узкий
 * rootMargin), через короткий таймаут он всё равно становится видимым —
 * иначе карточка остаётся opacity:0 навсегда.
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
    if (media.matches || typeof IntersectionObserver === 'undefined') {
      node.dataset.reveal = 'shown'
      return
    }

    let timer: number | undefined
    let fallback: number | undefined
    let done = false
    const show = () => {
      if (done) return
      done = true
      window.clearTimeout(timer)
      window.clearTimeout(fallback)
      node.dataset.reveal = 'shown'
    }

    // Arm only after hydration: the server content remains readable if JS fails.
    if (node.dataset.reveal !== 'shown') node.dataset.reveal = 'pending'

    const inViewAlready = () => {
      const rect = node.getBoundingClientRect()
      const viewH = window.innerHeight || document.documentElement.clientHeight
      return rect.bottom > 0 && rect.top < viewH
    }

    if (inViewAlready()) {
      timer = window.setTimeout(show, delay)
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          timer = window.setTimeout(show, delay)
          observer.unobserve(entry.target)
        }
      },
      // Soft margin: a tight negative bottom margin left mid-viewport cards pending forever.
      { rootMargin: '0px 0px 0px 0px', threshold: 0.01 },
    )

    observer.observe(node)

    // Safety: never leave the block invisible after a fast scroll / deep link.
    fallback = window.setTimeout(show, Math.max(1400, delay + 900))

    const onMotionChange = () => {
      if (!media.matches) return
      show()
      observer.disconnect()
    }
    media.addEventListener('change', onMotionChange)

    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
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
