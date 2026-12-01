import type { CSSProperties } from 'react'

/**
 * Единый логотип Scatta — тот же знак, что в шапке лендинга `/`:
 * четыре скруглённых квадрата, нижний правый — accent blue.
 *
 * Три «чернильных» квадрата берут `currentColor` (в dark это `--sc-text`),
 * чтобы не оставаться чёрными на графите. `reversed` — белый знак на тёмном
 * маркетинговом фоне без темы кабинета.
 *
 * `mark` — только знак (rail сайдбара / тесная шапка).
 * Иначе — знак + слово «Scatta».
 */

function Mark({ size }: { size: number }) {
  return (
    <svg
      className="block shrink-0"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden
    >
      <rect x="2" y="2" width="9" height="9" rx="2.2" fill="currentColor" />
      <rect x="13" y="2" width="9" height="9" rx="2.2" fill="currentColor" />
      <rect x="2" y="13" width="9" height="9" rx="2.2" fill="currentColor" />
      <rect x="13" y="13" width="9" height="9" rx="4.5" fill="var(--sc-accent, #266DF0)" />
    </svg>
  )
}

export function Logo({
  className = '',
  mark = false,
  reversed = false,
  height = 26,
}: {
  className?: string
  mark?: boolean
  reversed?: boolean
  height?: number
}) {
  const color = reversed ? '#FFFFFF' : 'var(--sc-text, #141516)'
  const style = {
    ['--logo-h' as string]: `${height}px`,
    height: 'var(--logo-h)',
    color,
  } as CSSProperties

  if (mark) {
    return (
      <span className={`inline-flex shrink-0 items-center ${className}`} style={style} role="img" aria-label="Scatta">
        <Mark size={height} />
      </span>
    )
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center gap-[0.45em] ${className}`}
      style={{
        ...style,
        fontFamily: 'var(--font-scatta-sans), var(--sc-font)',
        fontSize: `calc(var(--logo-h) * 0.72)`,
        fontWeight: 600,
        letterSpacing: '-0.03em',
        lineHeight: 1,
      }}
      role="img"
      aria-label="Scatta"
    >
      <Mark size={height} />
      <span aria-hidden>Scatta</span>
    </span>
  )
}
