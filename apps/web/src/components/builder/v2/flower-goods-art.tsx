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

function CandleArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path className={ui.flowerArtKraft} d="M58 128h44v-54c0-6-5-10-10-10H68c-5 0-10 4-10 10v54z" />
    <path className={ui.flowerArtKraftFold} d="M58 84h44" strokeWidth="1.6" />
    <path className={ui.flowerArtStem} d="M80 64v-10" strokeWidth="2.2" />
    <ellipse className={ui.flowerArtRoseLight} cx="80" cy="50" rx="7" ry="10" />
    <ellipse className={ui.flowerArtRose} cx="80" cy="48" rx="4" ry="6" />
  </g>
}

function MugArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path className={ui.flowerArtKraft} d="M48 56h52v58c0 8-6 14-14 14H62c-8 0-14-6-14-14V56z" />
    <path className={ui.flowerArtKraftFold} d="M100 72h14c8 0 14 6 14 14s-6 14-14 14h-14" strokeWidth="2" />
    <path className={ui.flowerArtRose} d="M64 78c6-8 16-8 22 0" strokeWidth="2" />
    <circle className={ui.flowerArtRoseLight} cx="75" cy="72" r="3" />
  </g>
}

function TeddyArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <circle className={ui.flowerArtKraft} cx="56" cy="58" r="12" />
    <circle className={ui.flowerArtKraft} cx="104" cy="58" r="12" />
    <circle className={ui.flowerArtKraft} cx="80" cy="78" r="28" />
    <circle className={ui.flowerArtKraft} cx="80" cy="112" r="22" />
    <circle className={ui.flowerArtRoseDeep} cx="70" cy="74" r="3" />
    <circle className={ui.flowerArtRoseDeep} cx="90" cy="74" r="3" />
    <ellipse className={ui.flowerArtRose} cx="80" cy="86" rx="5" ry="4" />
  </g>
}

function SweetsArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect className={ui.flowerArtKraft} x="46" y="58" width="68" height="48" rx="10" />
    <path className={ui.flowerArtRibbon} d="M46 82h68" />
    <path className={ui.flowerArtRibbonTail} d="M80 58v48" />
    <circle className={ui.flowerArtRose} cx="66" cy="70" r="5" />
    <circle className={ui.flowerArtRoseLight} cx="94" cy="94" r="5" />
  </g>
}

function CardArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect className={ui.flowerArtKraft} x="42" y="48" width="76" height="64" rx="6" />
    <path className={ui.flowerArtKraftFold} d="M42 64h76" strokeWidth="1.6" />
    <path className={ui.flowerArtRose} d="M64 88c8-10 24-10 32 0" strokeWidth="2.2" />
    <circle className={ui.flowerArtRoseLight} cx="80" cy="80" r="4" />
  </g>
}

function BalloonArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <ellipse className={ui.flowerArtRose} cx="80" cy="64" rx="26" ry="32" />
    <path className={ui.flowerArtStem} d="M80 96c0 10 6 18 0 28" strokeWidth="2" />
    <path className={ui.flowerArtRibbon} d="M74 112c8 4 12-4 20 0" />
  </g>
}

function VaseArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path className={ui.flowerArtKraft} d="M58 48h44l8 20-10 56H60L50 68z" />
    <path className={ui.flowerArtKraftFold} d="M54 68h52" strokeWidth="1.6" />
    <path className={ui.flowerArtStem} d="M80 48v-16" strokeWidth="2" />
    <ellipse className={ui.flowerArtLeafFill} cx="70" cy="36" rx="10" ry="5" transform="rotate(-30 70 36)" />
    <ellipse className={ui.flowerArtRose} cx="88" cy="34" rx="8" ry="6" />
  </g>
}

function GiftArt() {
  return <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <rect className={ui.flowerArtKraft} x="48" y="66" width="64" height="48" rx="6" />
    <path className={ui.flowerArtRibbon} d="M48 90h64M80 66v48" />
    <path className={ui.flowerArtRibbonTail} d="M80 66c-10-14-24-10-24 2 0 8 10 12 24 16 14-4 24-8 24-16 0-12-14-16-24-2z" />
  </g>
}
