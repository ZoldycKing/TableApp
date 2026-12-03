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
    <Shadow rx={30} />
    {/* Glass jar */}
    <path className={ui.flowerArtChrysStroke} d="M52 78h56v40c0 10-8 18-18 18H70c-10 0-18-8-18-18V78z" strokeWidth="2.6" />
    <path className={ui.flowerArtKraftFold} d="M56 86h48" strokeWidth="1.6" opacity="0.35" />
    <path className={ui.flowerArtKraftFold} d="M58 118h44" strokeWidth="1.6" opacity="0.25" />
    {/* Wax fill */}
    <path className={ui.flowerArtRibbon} d="M58 96h44v22c0 6-5 10-10 10H68c-5 0-10-4-10-10V96z" />
    <ellipse className={ui.flowerArtRibbonTail} cx="80" cy="96" rx="22" ry="5" />
    {/* Lid / rim */}
    <rect className={ui.flowerArtChrysStroke} x="48" y="70" width="64" height="10" rx="3" strokeWidth="2.4" />
    <ellipse className={ui.flowerArtKraft} cx="80" cy="70" rx="32" ry="5" />
    {/* Wick + flame */}
    <path className={ui.flowerArtKraftFold} d="M80 96V62" strokeWidth="2.2" />
    <ellipse className={ui.flowerArtRose} cx="80" cy="52" rx="9" ry="14" />
    <ellipse className={ui.flowerArtRoseLight} cx="80" cy="48" rx="4" ry="7" />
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
    <Shadow rx={30} />
    <path className={ui.flowerArtStem} d="M76 74C72 58 66 48 56 40M84 74c2-14 8-26 20-34M80 74V36" strokeWidth="2.6" />
    <ellipse className={ui.flowerArtLeafFill} cx="62" cy="62" rx="10" ry="4.6" transform="rotate(-38 62 62)" />
    <ellipse className={ui.flowerArtLeafFill} cx="98" cy="60" rx="10" ry="4.6" transform="rotate(38 98 60)" />
    <circle className={ui.flowerArtRoseDeep} cx="80" cy="30" r="13" />
    <circle className={ui.flowerArtRose} cx="80" cy="30" r="10" />
    <path className={ui.flowerArtRoseLight} d="M73 30c0-5 4-8 8-7 4 1 6 5 4 8-3-3-8-3-12-1z" />
    <circle className={ui.flowerArtTulip} cx="54" cy="38" r="9" />
    <circle className={ui.flowerArtTulipLight} cx="106" cy="38" r="9" />
    <path className={ui.flowerArtTulipDeep} d="M66 70h28c0 10 16 18 16 40 0 14-8 22-18 22H68c-10 0-18-8-18-22 0-22 16-30 16-40z" />
    <ellipse className={ui.flowerArtTulipDeep} cx="80" cy="70" rx="14" ry="4" />
    <path className={ui.flowerArtChrysPetal} d="M58 100c-2 8 0 16 4 22" strokeWidth="3" opacity="0.5" />
    <path className={ui.flowerArtKraftFold} d="M54 98h52" strokeWidth="1.6" opacity="0.5" />
    <path className={ui.flowerArtKraftFold} d="M52 108h56" strokeWidth="1.6" opacity="0.5" />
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
