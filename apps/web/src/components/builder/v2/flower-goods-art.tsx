import type { FlowerCatalogArtKey } from '@/lib/flower-catalog-shared'
import ui from './view.module.css'

/** Flat SVG thumbs for storefront goods — same stroke language as bouquet art. */
export function FlowerGoodsArt({ artKey, title }: { artKey: string; title?: string }) {
  const key = (artKey || 'gift') as FlowerCatalogArtKey | string
  return <svg className={ui.flowerBouquetArt} viewBox="0 0 160 160" role="img" aria-label={title || 'Товар'}>
    <rect width="160" height="160" fill="transparent" />
    {key === 'candle' ? <CandleArt />
      : key === 'mug' ? <MugArt />
        : key === 'teddy' ? <TeddyArt />
          : key === 'sweets' ? <SweetsArt />
            : key === 'card' ? <CardArt />
              : key === 'balloon' ? <BalloonArt />
                : key === 'vase' ? <VaseArt />
                  : <GiftArt />}
  </svg>
}

const G = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

function Shadow({ cx = 80, rx = 38 }: { cx?: number; rx?: number }) {
  return <ellipse className={ui.flowerArtShadow} cx={cx} cy="134" rx={rx} ry="5" />
}

function CandleArt() {
  return <g {...G}>
    <Shadow rx={24} />
    {/* Plain wax cylinder */}
    <rect className={ui.flowerArtKraft} x="56" y="62" width="48" height="66" rx="8" />
    <ellipse className={ui.flowerArtKraft} cx="80" cy="62" rx="24" ry="7" />
    <ellipse className={ui.flowerArtRibbonTail} cx="80" cy="62" rx="18" ry="4.5" opacity="0.55" />
    <path className={ui.flowerArtKraftFold} d="M64 84h32M64 102h32" strokeWidth="1.6" opacity="0.28" />
    {/* Wick + small flame */}
    <path className={ui.flowerArtKraftFold} d="M80 62V48" strokeWidth="2.2" />
    <path className={ui.flowerArtRose} d="M80 48c-4.5-.2-7-5.5-3.8-10.5 1.6 2.6 3.6 3.8 3.8 6.2.2-2.4 2.2-3.6 3.8-6.2C87 42.5 84.5 47.8 80 48z" />
    <ellipse className={ui.flowerArtRoseLight} cx="80" cy="42" rx="2.2" ry="3.6" />
  </g>
}

function MugArt() {
  return <g {...G}>
    <Shadow rx={40} />
    <path className={ui.flowerArtKraftFold} d="M62 50c-5-6 5-10 0-18M78 50c-5-6 5-10 0-18" strokeWidth="2.4" opacity="0.4" />
    <path className={ui.flowerArtTulipDeep} d="M96 74h8c13 0 20 8 20 19s-7 19-20 19h-10v-9h9c7 0 11-4 11-10s-4-10-11-10h-7z" />
    <path className={ui.flowerArtTulip} d="M40 62h60v46c0 14-8 24-20 24H60c-12 0-20-10-20-24V62z" />
    <ellipse className={ui.flowerArtTulipDeep} cx="70" cy="62" rx="30" ry="7" />
    <ellipse className={ui.flowerArtKraft} cx="70" cy="62" rx="25" ry="4.5" />
    <path className={ui.flowerArtRose} d="M70 108c-10-6-14-11-14-15 0-4 3-6 6-6 3 0 6 2 8 5 2-3 5-5 8-5 3 0 6 2 6 6 0 4-4 9-14 15z" />
    <path className={ui.flowerArtChrysStroke} d="M48 74v26" strokeWidth="3" opacity="0.5" />
  </g>
}

function TeddyArt() {
  return <g {...G}>
    <Shadow rx={36} />
    <circle className={ui.flowerArtKraft} cx="52" cy="124" r="11" />
    <circle className={ui.flowerArtKraft} cx="108" cy="124" r="11" />
    <circle className={ui.flowerArtKraft} cx="80" cy="108" r="26" />
    <circle className={ui.flowerArtKraft} cx="52" cy="98" r="9" />
    <circle className={ui.flowerArtKraft} cx="108" cy="98" r="9" />
    <ellipse className={ui.flowerArtRibbon} cx="80" cy="112" rx="14" ry="16" />
    <circle className={ui.flowerArtKraft} cx="54" cy="46" r="13" />
    <circle className={ui.flowerArtKraft} cx="106" cy="46" r="13" />
    <circle className={ui.flowerArtRibbonTail} cx="54" cy="46" r="6" />
    <circle className={ui.flowerArtRibbonTail} cx="106" cy="46" r="6" />
    <circle className={ui.flowerArtKraft} cx="80" cy="66" r="30" />
    <ellipse className={ui.flowerArtRibbon} cx="80" cy="76" rx="14" ry="11" />
    <circle className={ui.flowerArtRoseDeep} cx="68" cy="62" r="3.4" />
    <circle className={ui.flowerArtRoseDeep} cx="92" cy="62" r="3.4" />
    <ellipse className={ui.flowerArtRoseDeep} cx="80" cy="72" rx="4.6" ry="3.4" />
    <path className={ui.flowerArtKraftFold} d="M80 75v4M74 80c3 3 9 3 12 0" strokeWidth="1.8" />
    <path className={ui.flowerArtRose} d="M80 98l-13-6v12zM80 98l13-6v12z" />
    <circle className={ui.flowerArtRoseDeep} cx="80" cy="98" r="3.2" />
  </g>
}

function SweetsArt() {
  return <g {...G}>
    <Shadow rx={44} />
    <g transform="rotate(10 112 58)">
      <rect className={ui.flowerArtTulipDeep} x="86" y="44" width="52" height="18" rx="5" />
      <path className={ui.flowerArtRibbon} d="M107 46h8v18h-8z" />
    </g>
    <circle className={ui.flowerArtRoseDeep} cx="60" cy="80" r="10" />
    <circle className={ui.flowerArtKraft} cx="82" cy="76" r="10" />
    <circle className={ui.flowerArtRoseLight} cx="104" cy="80" r="10" />
    <circle className={ui.flowerArtChrysStroke} cx="57" cy="77" r="2.6" strokeWidth="0.8" />
    <path className={ui.flowerArtRibbonTail} d="M96 76l8 4-8 4zM112 76l-8 4 8 4z" />
    <rect className={ui.flowerArtRose} x="36" y="90" width="88" height="42" rx="8" />
    <rect className={ui.flowerArtRoseDeep} x="36" y="90" width="88" height="10" rx="5" />
    <rect className={ui.flowerArtRibbon} x="74" y="90" width="12" height="42" />
    <path className={ui.flowerArtRibbonTail} d="M80 90c-12-14-24-8-20 0 3 5 12 4 20 0zM80 90c12-14 24-8 20 0-3 5-12 4-20 0z" />
    <circle className={ui.flowerArtRibbon} cx="80" cy="90" r="4.2" />
  </g>
}

function CardArt() {
  return <g {...G}>
    <Shadow rx={46} />
    <path className={ui.flowerArtChrysPetal} d="M80 60l-46-8v62l46 10z" />
    <path className={ui.flowerArtChrysStroke} d="M80 60l46-8v62l-46 10z" />
    <path className={ui.flowerArtKraftFold} d="M80 60v64" strokeWidth="2" />
    <path className={ui.flowerArtKraftFold} d="M80 60l-46-8v62l46 10zM80 60l46-8v62l-46 10z" strokeWidth="1.6" opacity="0.55" />
    <path className={ui.flowerArtRose} d="M103 98c-10-7-14-12-14-17 0-4 3-6 6-6 3 0 6 2 8 5 2-3 5-5 8-5 3 0 6 2 6 6 0 5-4 10-14 17z" />
    <path className={ui.flowerArtKraftFold} d="M45 74l24 4M45 86l20 3M45 98l16 3" strokeWidth="2.2" opacity="0.45" />
  </g>
}

function BalloonArt() {
  return <g {...G}>
    <Shadow rx={20} />
    <path className={ui.flowerArtKraftFold} d="M80 100c-7 8 7 14 0 22s7 12 0 18" strokeWidth="2" />
    <path className={ui.flowerArtRose} d="M80 100C58 84 38 70 38 49c0-13 9-22 21-22 9 0 17 5 21 13 4-8 12-13 21-13 12 0 21 9 21 22 0 21-20 35-42 51z" />
    <path className={ui.flowerArtRoseDeep} d="M80 100C60 85 42 73 40 56c8 12 26 26 40 36 14-10 32-24 40-36-2 17-20 29-40 44z" opacity="0.5" />
    <path className={ui.flowerArtRoseLight} d="M52 42c0-6 4-10 10-10 3 0 6 1 8 3-6 0-12 3-14 9-1 2-4 2-4-2z" />
    <circle className={ui.flowerArtChrysStroke} cx="104" cy="48" r="3" strokeWidth="0.8" opacity="0.7" />
    <path className={ui.flowerArtRoseDeep} d="M80 98l-6 8h12z" />
  </g>
}

function VaseArt() {
  return <g {...G}>
    <Shadow rx={36} />
    <path className={ui.flowerArtStem} d="M74 68C68 48 58 36 44 28M86 68c6-18 16-32 32-40M80 68V24" strokeWidth="3.2" />
    <ellipse className={ui.flowerArtLeafFill} cx="56" cy="54" rx="14" ry="6" transform="rotate(-36 56 54)" />
    <ellipse className={ui.flowerArtLeafFill} cx="104" cy="52" rx="14" ry="6" transform="rotate(36 104 52)" />
    <circle className={ui.flowerArtRoseDeep} cx="80" cy="24" r="16" />
    <circle className={ui.flowerArtRose} cx="80" cy="24" r="12" />
    <path className={ui.flowerArtRoseLight} d="M72 24c0-6 5-10 10-9 5 1 7 6 5 10-4-4-10-4-15-1z" />
    <circle className={ui.flowerArtTulip} cx="48" cy="34" r="12" />
    <circle className={ui.flowerArtTulipLight} cx="112" cy="34" r="12" />
    <path className={ui.flowerArtTulipDeep} d="M60 64h40c2 12 20 22 20 46 0 16-10 26-22 26H62c-12 0-22-10-22-26 0-24 20-34 20-46z" />
    <ellipse className={ui.flowerArtTulipDeep} cx="80" cy="64" rx="20" ry="6" />
    <path className={ui.flowerArtChrysPetal} d="M50 98c-3 10 0 20 5 28" strokeWidth="3.4" opacity="0.5" />
    <path className={ui.flowerArtKraftFold} d="M48 92h64" strokeWidth="1.8" opacity="0.45" />
    <path className={ui.flowerArtKraftFold} d="M46 106h68" strokeWidth="1.8" opacity="0.45" />
  </g>
}

function GiftArt() {
  return <g {...G}>
    <Shadow rx={42} />
    <rect className={ui.flowerArtKraft} x="40" y="76" width="80" height="54" rx="6" />
    <rect className={ui.flowerArtKraft} x="34" y="62" width="92" height="20" rx="6" />
    <path className={ui.flowerArtKraftFold} d="M40 84h80" strokeWidth="1.4" opacity="0.5" />
    <rect className={ui.flowerArtRibbon} x="73" y="62" width="14" height="68" />
    <path className={ui.flowerArtRibbonTail} d="M80 62c-14-20-34-14-28-4 4 6 18 6 28 4zM80 62c14-20 34-14 28-4-4 6-18 6-28 4z" />
    <circle className={ui.flowerArtRibbon} cx="80" cy="62" r="5" />
  </g>
}
