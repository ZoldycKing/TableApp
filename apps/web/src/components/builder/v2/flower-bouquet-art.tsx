import type { ReactNode } from 'react'
import type { FlowerGlyph } from '@/lib/flower-glyph'
import ui from './view.module.css'

/** Flat inline SVG bouquet illustrations — one style, composition-matched colours. */
export function FlowerBouquetArt({
  glyph,
  size = 'card',
}: {
  glyph: FlowerGlyph
  size?: 'card' | 'detail' | 'line'
}) {
  return (
    <span
      className={ui.flowerStorefrontThumb}
      data-flower={glyph.key}
      data-tint={glyph.key}
      data-size={size}
      data-art=""
      aria-hidden
    >
      <svg className={ui.flowerBouquetArt} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg">
        {glyph.key === 'rose' ? <RoseArt />
          : glyph.key === 'tulip' ? <TulipArt />
            : glyph.key === 'chrys' || glyph.key === 'bloom' ? <ChrysArt />
              : glyph.key === 'mix' ? <MixArt />
                : <LeafArt />}
      </svg>
    </span>
  )
}

function Wrap({ children }: { children: ReactNode }) {
  return (
    <>
      <ellipse className={ui.flowerArtShadow} cx="60" cy="108" rx="22" ry="5" />
      {children}
    </>
  )
}

function Stem() {
  return (
    <>
      <path className={ui.flowerArtStem} d="M58 62c2 14 1 28 2 38" strokeWidth="3.2" strokeLinecap="round" />
      <path className={ui.flowerArtLeaf} d="M60 78c-10 4-16 2-20-2" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path className={ui.flowerArtLeaf} d="M61 86c9 3 15 1 19-3" strokeWidth="3" strokeLinecap="round" fill="none" />
    </>
  )
}

function RoseArt() {
  return (
    <Wrap>
      <Stem />
      <circle className={ui.flowerArtRoseDeep} cx="60" cy="42" r="22" />
      <circle className={ui.flowerArtRose} cx="60" cy="42" r="15" />
      <circle className={ui.flowerArtRoseLight} cx="60" cy="42" r="8" />
      <path className={ui.flowerArtRoseDeepStroke} d="M52 36c4-6 12-6 16 0" strokeWidth="2" strokeLinecap="round" />
      <path className={ui.flowerArtRoseDeepStroke} d="M50 44c6 5 14 5 20 0" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
      <circle className={ui.flowerArtRose} cx="44" cy="54" r="7" opacity="0.9" />
      <circle className={ui.flowerArtRoseDeep} cx="76" cy="52" r="6.5" opacity="0.85" />
    </Wrap>
  )
}

function TulipArt() {
  return (
    <Wrap>
      <Stem />
      <path
        className={ui.flowerArtTulip}
        d="M44 58c0-18 8-34 16-38 8 4 16 20 16 38-5-4-11-6-16-6s-11 2-16 6Z"
      />
      <path
        className={ui.flowerArtTulipDeepStroke}
        d="M52 56c2-12 6-22 8-26 2 4 6 14 8 26"
        strokeWidth="2"
        strokeLinecap="round"
        opacity="0.75"
      />
      <path className={ui.flowerArtLeaf} d="M40 62c6-3 12-4 20-4s14 1 20 4" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
    </Wrap>
  )
}

function ChrysArt() {
  return (
    <Wrap>
      <Stem />
      <g className={ui.flowerArtChrys}>
        {Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2
          const x = 60 + Math.cos(a) * 18
          const y = 42 + Math.sin(a) * 18
          return <ellipse key={i} cx={x} cy={y} rx="7" ry="12" transform={`rotate(${(a * 180) / Math.PI} ${x} ${y})`} />
        })}
      </g>
      <circle className={ui.flowerArtChrysCenter} cx="60" cy="42" r="10" />
      <circle className={ui.flowerArtChrysCore} cx="60" cy="42" r="5" />
      <path className={ui.flowerArtEuca} d="M38 70c8-8 16-8 22-2" strokeWidth="4" strokeLinecap="round" opacity="0.85" />
      <path className={ui.flowerArtEuca} d="M82 68c-7-7-14-6-20 0" strokeWidth="4" strokeLinecap="round" opacity="0.75" />
    </Wrap>
  )
}

function MixArt() {
  return (
    <Wrap>
      <path className={ui.flowerArtStem} d="M58 64c1 12 0 24 1 34" strokeWidth="3" strokeLinecap="round" />
      <path className={ui.flowerArtLeaf} d="M62 70c10 2 16 0 20-4" strokeWidth="3" strokeLinecap="round" />
      <circle className={ui.flowerArtRose} cx="48" cy="46" r="12" />
      <circle className={ui.flowerArtRoseLight} cx="48" cy="46" r="5" />
      <path className={ui.flowerArtTulip} d="M68 58c0-14 6-26 12-30 6 4 12 16 12 30-4-3-8-5-12-5s-8 2-12 5Z" />
      <circle className={ui.flowerArtChrysStroke} cx="58" cy="34" r="8" />
      <path className={ui.flowerArtEuca} d="M36 62c8-6 14-4 18 2" strokeWidth="3.5" strokeLinecap="round" />
    </Wrap>
  )
}

function LeafArt() {
  return (
    <Wrap>
      <Stem />
      <ellipse className={ui.flowerArtEucaFill} cx="48" cy="48" rx="14" ry="22" transform="rotate(-28 48 48)" />
      <ellipse className={ui.flowerArtLeafFill} cx="72" cy="44" rx="12" ry="20" transform="rotate(24 72 44)" opacity="0.9" />
      <ellipse className={ui.flowerArtEucaDeepFill} cx="60" cy="56" rx="10" ry="16" transform="rotate(8 60 56)" opacity="0.85" />
    </Wrap>
  )
}
