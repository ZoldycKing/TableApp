import type { ReactNode } from 'react'
import type { FlowerGlyph } from '@/lib/flower-glyph'
import ui from './view.module.css'

/** Flat SVG bouquet art — clustered heads, eucalyptus, kraft wrap. Same soft style for every glyph. */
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
      {/* Line thumbs crop the wide eucalyptus wings so the bouquet still reads as flowers, not antlers. */}
      <svg
        className={ui.flowerBouquetArt}
        viewBox={size === 'line' ? '28 12 64 88' : '0 0 120 120'}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {glyph.key === 'rose' ? <RoseBouquet />
          : glyph.key === 'tulip' ? <TulipBouquet />
            : glyph.key === 'chrys' || glyph.key === 'bloom' ? <ChrysBouquet />
              : glyph.key === 'mix' ? <MixBouquet />
                : <LeafBouquet />}
      </svg>
    </span>
  )
}

/** Kraft cone + ribbon at the gather point. Flowers draw above this. */
function KraftWrap({ children }: { children: ReactNode }) {
  return (
    <>
      <ellipse className={ui.flowerArtShadow} cx="60" cy="112" rx="28" ry="4.5" />
      {/* kraft fan / cone */}
      <path
        className={ui.flowerArtKraft}
        d="M34 58c6 18 12 34 26 46 14-12 20-28 26-46-8 6-17 9-26 9s-18-3-26-9Z"
      />
      <path
        className={ui.flowerArtKraftFold}
        d="M48 64c4 14 8 28 12 38 4-10 8-24 12-38"
        opacity="0.35"
      />
      {/* ribbon tie */}
      <ellipse className={ui.flowerArtRibbon} cx="60" cy="78" rx="11" ry="4.5" />
      <path className={ui.flowerArtRibbonTail} d="M50 79c-6 4-10 10-9 14 4-2 8-5 10-9" />
      <path className={ui.flowerArtRibbonTail} d="M70 79c6 4 10 10 9 14-4-2-8-5-10-9" />
      {children}
    </>
  )
}

function Euca({ cx, cy, r = 5.5, rotate = 0 }: { cx: number; cy: number; r?: number; rotate?: number }) {
  return (
    <ellipse
      className={ui.flowerArtEucaDisc}
      cx={cx}
      cy={cy}
      rx={r}
      ry={r * 0.92}
      transform={rotate ? `rotate(${rotate} ${cx} ${cy})` : undefined}
    />
  )
}

function EucaSprig({ x, y, tilt = -18 }: { x: number; y: number; tilt?: number }) {
  return (
    <g transform={`rotate(${tilt} ${x} ${y})`}>
      <Euca cx={x} cy={y} r={5.2} />
      <Euca cx={x + 7} cy={y - 6} r={4.6} />
      <Euca cx={x - 6} cy={y - 7} r={4.4} />
      <Euca cx={x + 2} cy={y - 13} r={3.8} />
    </g>
  )
}

function GreeneryLeaf({ cx, cy, rotate = 0, deep = false }: { cx: number; cy: number; rotate?: number; deep?: boolean }) {
  return (
    <ellipse
      className={deep ? ui.flowerArtLeafDeep : ui.flowerArtLeafFill}
      cx={cx}
      cy={cy}
      rx={7}
      ry={12}
      transform={`rotate(${rotate} ${cx} ${cy})`}
    />
  )
}

function RoseHead({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  const r = 9 * s
  return (
    <g>
      <circle className={ui.flowerArtRoseDeep} cx={cx} cy={cy} r={r} />
      <circle className={ui.flowerArtRose} cx={cx} cy={cy} r={r * 0.68} />
      <circle className={ui.flowerArtRoseLight} cx={cx} cy={cy} r={r * 0.34} />
    </g>
  )
}

/** Pink cup tulip — soft pink, never overdue-red. */
function TulipHead({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  const w = 11 * s
  const h = 16 * s
  return (
    <path
      className={ui.flowerArtTulip}
      d={`M${cx - w} ${cy + h * 0.35}
        c0 ${-h * 0.55} ${w * 0.35} ${-h} ${w} ${-h * 1.15}
        c${w * 0.65} ${h * 0.15} ${w} ${h * 0.6} ${w} ${h * 1.15}
        c${-w * 0.28} ${-h * 0.18} ${-w * 0.65} ${-h * 0.28} ${-w} ${-h * 0.28}
        s${-w * 0.72} ${h * 0.1} ${-w} ${h * 0.28}Z`}
    />
  )
}

/** Layered white chrysanthemum with pale-yellow centre — no dark pupil. */
function ChrysHead({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) {
  const outer = 9
  const inner = 7
  const reach = 9.2 * s
  return (
    <g>
      {Array.from({ length: outer }, (_, i) => {
        const a = (i / outer) * Math.PI * 2
        const x = cx + Math.cos(a) * reach * 0.62
        const y = cy + Math.sin(a) * reach * 0.62
        const deg = (a * 180) / Math.PI
        return (
          <ellipse
            key={`o${i}`}
            className={ui.flowerArtChrysPetal}
            cx={x}
            cy={y}
            rx={3.6 * s}
            ry={7.6 * s}
            transform={`rotate(${deg} ${x} ${y})`}
          />
        )
      })}
      {Array.from({ length: inner }, (_, i) => {
        const a = (i / inner) * Math.PI * 2 + Math.PI / inner
        const x = cx + Math.cos(a) * reach * 0.32
        const y = cy + Math.sin(a) * reach * 0.32
        const deg = (a * 180) / Math.PI
        return (
          <ellipse
            key={`i${i}`}
            className={ui.flowerArtChrys}
            cx={x}
            cy={y}
            rx={2.8 * s}
            ry={5.4 * s}
            transform={`rotate(${deg} ${x} ${y})`}
          />
        )
      })}
      <circle className={ui.flowerArtChrysCenter} cx={cx} cy={cy} r={3.1 * s} />
    </g>
  )
}

function RoseBouquet() {
  return (
    <KraftWrap>
      <EucaSprig x={28} y={48} tilt={-32} />
      <EucaSprig x={90} y={46} tilt={28} />
      <GreeneryLeaf cx={38} cy={52} rotate={-40} />
      <GreeneryLeaf cx={82} cy={50} rotate={36} deep />
      <RoseHead cx={46} cy={40} s={0.95} />
      <RoseHead cx={74} cy={38} s={1} />
      <RoseHead cx={60} cy={28} s={1.12} />
      <RoseHead cx={52} cy={50} s={0.82} />
      <RoseHead cx={68} cy={52} s={0.78} />
      <RoseHead cx={60} cy={44} s={0.7} />
      <RoseHead cx={40} cy={34} s={0.72} />
    </KraftWrap>
  )
}

function TulipBouquet() {
  return (
    <KraftWrap>
      <EucaSprig x={26} y={50} tilt={-28} />
      <EucaSprig x={92} y={48} tilt={30} />
      <GreeneryLeaf cx={36} cy={54} rotate={-44} deep />
      <GreeneryLeaf cx={84} cy={52} rotate={40} />
      <TulipHead cx={44} cy={36} s={0.92} />
      <TulipHead cx={60} cy={26} s={1.05} />
      <TulipHead cx={76} cy={34} s={0.95} />
      <TulipHead cx={52} cy={44} s={0.82} />
      <TulipHead cx={68} cy={46} s={0.78} />
      <TulipHead cx={38} cy={48} s={0.7} />
      <TulipHead cx={82} cy={46} s={0.68} />
    </KraftWrap>
  )
}

function ChrysBouquet() {
  return (
    <KraftWrap>
      <EucaSprig x={24} y={50} tilt={-30} />
      <EucaSprig x={94} y={48} tilt={32} />
      <GreeneryLeaf cx={34} cy={54} rotate={-38} />
      <GreeneryLeaf cx={86} cy={52} rotate={42} deep />
      <ChrysHead cx={46} cy={36} s={0.95} />
      <ChrysHead cx={72} cy={34} s={1} />
      <ChrysHead cx={60} cy={24} s={1.1} />
      <ChrysHead cx={52} cy={48} s={0.82} />
      <ChrysHead cx={70} cy={50} s={0.8} />
      <ChrysHead cx={38} cy={46} s={0.72} />
      <ChrysHead cx={82} cy={44} s={0.7} />
    </KraftWrap>
  )
}

function MixBouquet() {
  return (
    <KraftWrap>
      <EucaSprig x={26} y={48} tilt={-34} />
      <EucaSprig x={92} y={46} tilt={30} />
      <GreeneryLeaf cx={36} cy={54} rotate={-42} deep />
      <GreeneryLeaf cx={84} cy={52} rotate={38} />
      <RoseHead cx={48} cy={32} s={1} />
      <RoseHead cx={66} cy={28} s={0.95} />
      <RoseHead cx={58} cy={44} s={0.78} />
      <TulipHead cx={40} cy={44} s={0.85} />
      <TulipHead cx={76} cy={40} s={0.9} />
      <TulipHead cx={70} cy={52} s={0.72} />
      <RoseHead cx={52} cy={54} s={0.7} />
    </KraftWrap>
  )
}

function LeafBouquet() {
  return (
    <KraftWrap>
      <EucaSprig x={30} y={42} tilt={-24} />
      <EucaSprig x={88} y={40} tilt={22} />
      <EucaSprig x={48} y={28} tilt={-8} />
      <EucaSprig x={70} y={26} tilt={12} />
      <GreeneryLeaf cx={42} cy={46} rotate={-32} />
      <GreeneryLeaf cx={78} cy={44} rotate={28} deep />
      <GreeneryLeaf cx={56} cy={36} rotate={-8} />
      <GreeneryLeaf cx={64} cy={48} rotate={18} deep />
      <Euca cx={50} cy={52} r={5} />
      <Euca cx={68} cy={54} r={4.6} />
      <Euca cx={60} cy={40} r={5.4} />
    </KraftWrap>
  )
}
