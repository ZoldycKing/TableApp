import type { ReactElement } from 'react'
import type { AppMarkKey } from '@tableapp/schema/app-marks'

/*
 * Собственный набор: линии на сетке 24, stroke 1.75, скруглённые концы и углы,
 * цвет — currentColor. Ни один рисунок не взят из чужих наборов.
 */
export const APP_GLYPHS: Record<AppMarkKey, ReactElement> = {
  shop: (
    <>
      <path d="M3 9.5 4.6 4.5h14.8L21 9.5" />
      <path d="M3 9.5a2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0 2.25 2.25 0 0 0 4.5 0" />
      <path d="M5 11.5V20h14v-8.5M10 20v-4.5h4V20" />
    </>
  ),
  flowers: (
    <>
      {/* Ромашка анфас — пять лепестков вокруг сердцевины */}
      <g transform="translate(12 9.2)">
        <ellipse cx="0" cy="-4.4" rx="2.15" ry="3.5" />
        <ellipse cx="0" cy="-4.4" rx="2.15" ry="3.5" transform="rotate(72)" />
        <ellipse cx="0" cy="-4.4" rx="2.15" ry="3.5" transform="rotate(144)" />
        <ellipse cx="0" cy="-4.4" rx="2.15" ry="3.5" transform="rotate(216)" />
        <ellipse cx="0" cy="-4.4" rx="2.15" ry="3.5" transform="rotate(288)" />
        <circle cx="0" cy="0" r="2.35" />
      </g>
      <path d="M12 13.4V21" />
      <path d="M12 16.8c-2.8.1-4.6 1.6-5.2 3.6" />
      <path d="M12 15.6c2.2.5 3.8 1.7 4.4 3.4" />
    </>
  ),
  cafe: (
    <>
      <path d="M5 10h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5v-5Z" />
      <path d="M16 11.5h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8.5 3v2.5M11.5 3v2.5M3 21.5h13" />
    </>
  ),
  salon: (
    <>
      <circle cx="7" cy="17" r="2.5" />
      <circle cx="17" cy="17" r="2.5" />
      <path d="M8.8 15.2 17 4M15.2 15.2 7 4" />
    </>
  ),
  barber: (
    <>
      <rect x="8.5" y="5" width="7" height="15" rx="2" />
      <path d="M8.5 9.5 15.5 6.5M8.5 14.5l7-3M7 3.5h10M7 20.5h10" />
    </>
  ),
  fitness: (
    <>
      <rect x="3" y="8" width="3" height="8" rx="1" />
      <rect x="18" y="8" width="3" height="8" rx="1" />
      <path d="M6 12h12M1.5 10.5v3M22.5 10.5v3" />
    </>
  ),
  medical: (
    <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6v-6Z" />
  ),
  dental: (
    <path d="M7 4.5c-2 0-3.5 1.6-3.5 3.8 0 2.2.8 3.6 1.6 5.2.6 1.2.9 3.5 1.3 6 .3 1.7 1.4 1.5 2 .2.4-1.4.8-2.8 1.6-2.8h1.9c.8 0 1.2 1.4 1.6 2.8.6 1.3 1.7 1.5 2-.2.4-2.5.7-4.8 1.3-6 .8-1.6 1.6-3 1.6-5.2 0-2.2-1.5-3.8-3.5-3.8-1.6 0-2.5.9-5 .9s-3.4-.9-5-.9Z" />
  ),
  car: (
    <>
      <path d="M3 14.5 5 9.5h14l2 5V17H3Z" />
      <path d="M3 14.5h18" />
      <circle cx="7.5" cy="17" r="1.8" />
      <circle cx="16.5" cy="17" r="1.8" />
    </>
  ),
  warehouse: (
    <>
      <path d="M3.5 8.5 12 4l8.5 4.5v8.5L12 21.5l-8.5-4.5V8.5Z" />
      <path d="M3.5 8.5 12 12.5l8.5-4M12 12.5v9" />
    </>
  ),
  delivery: (
    <>
      <path d="M3 6.5h10.5V16H3Z" />
      <path d="M13.5 10h3.5l3.5 3.5V16h-7" />
      <circle cx="7" cy="17.5" r="1.8" />
      <circle cx="17" cy="17.5" r="1.8" />
    </>
  ),
  orders: (
    <>
      <path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5L6 21Z" />
      <path d="M9 8h6M9 12h6M9 16h3" />
    </>
  ),
  clients: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.5 19.5c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5" />
      <path d="M15 4.8a3.2 3.2 0 0 1 0 6.2M17 14.7c1.9.5 3.2 2.2 3.5 4.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3.5v3M16 3.5v3" />
      <path d="M12 14v3" />
    </>
  ),
  finance: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2.5" />
      <path d="M3 10h18M16.5 14.5h1" />
      <path d="M7 6V5a1.5 1.5 0 0 1 1.5-1.5h8" />
    </>
  ),
  tasks: (
    <>
      <rect x="4" y="4" width="16" height="17" rx="2.5" />
      <path d="M9.5 2.5v3M14.5 2.5v3" />
      <path d="M8 11l1.5 1.5L12.5 9M14 11h2M8 16.5h8" />
    </>
  ),
  realestate: (
    <>
      <path d="M4 10.5 12 4l8 6.5V20H4Z" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
  education: (
    <>
      <path d="M2.5 9.5 12 5l9.5 4.5L12 14Z" />
      <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
      <path d="M21.5 9.5V15" />
    </>
  ),
  events: (
    <>
      <path d="M3 8.5V6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v2a2.5 2.5 0 0 0 0 5v2a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 15.5v-2a2.5 2.5 0 0 0 0-5Z" />
      <path d="M15 5.5v2M15 11v2M15 16.5v2" />
    </>
  ),
  tools: (
    <>
      {/* Крупный ключ по диагонали — заполняет всю плашку */}
      <path d="M15.2 2.8a4.6 4.6 0 0 0 6 6L12.4 17.6a3 3 0 1 1-4.2-4.2L15.2 2.8Z" />
      <path d="M18.6 4.4 20.4 6.2" />
      <path d="M7.2 16.8 4 20" />
      <path d="M4 17.8v2.2H6.2" />
    </>
  ),
  animals: (
    <>
      <path d="M12 13c-2.8 0-5.5 3.2-5.5 5.2 0 1.4 1 2 2.2 2 1.4 0 2-.7 3.3-.7s1.9.7 3.3.7c1.2 0 2.2-.6 2.2-2 0-2-2.7-5.2-5.5-5.2Z" />
      <circle cx="5.5" cy="11" r="1.5" />
      <circle cx="9.2" cy="7.3" r="1.5" />
      <circle cx="14.8" cy="7.3" r="1.5" />
      <circle cx="18.5" cy="11" r="1.5" />
    </>
  ),
  clothes: (
    <path d="M8.5 3.5 4 6l1.5 4 2.5-1V20h8V9l2.5 1L20 6l-4.5-2.5c-.8 1.4-2.1 2.2-3.5 2.2S9.3 4.9 8.5 3.5Z" />
  ),
  devices: (
    <>
      <rect x="4" y="5" width="16" height="11" rx="2" />
      <path d="M2.5 19h19" />
    </>
  ),
  documents: (
    <>
      <path d="M6 3h8l4.5 4.5V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Z" />
      <path d="M14 3v4.5h4.5M8.5 12h7M8.5 15.5h7" />
    </>
  ),
  projects: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      <path d="M9.5 4v16M14.5 4v16M6 8h2M6 12h2M11.5 8h1.5M16.5 8h1.5" />
    </>
  ),
  factory: (
    <>
      {/* Корпус завода, центрирован на сетке 24 */}
      <path d="M3 20.5V10.5l4.2 2.8V8.8l4.2 2.8V5.5h3.2V3h2.4v2.5H21v15Z" />
      <path d="M3 20.5h18" />
      <path d="M5.8 16.5h2.6v2.8H5.8zM10.7 16.5h2.6v2.8h-2.6zM15.6 16.5h2.6v2.8h-2.6z" />
      <path d="M5.8 12.8h2.6v2.6H5.8zM10.7 12.8h2.6v2.6h-2.6zM15.6 12.8h2.6v2.6h-2.6z" />
      <path d="M17.2 3c.3-1.1 1.1-1.9 2.2-2.3" />
    </>
  ),
  rental: (
    <>
      <circle cx="6" cy="16" r="3.5" />
      <circle cx="18" cy="16" r="3.5" />
      <path d="M6 16l3.2-6h5.6L18 16M9.2 10 12.6 16" />
    </>
  ),
  general: (
    <>
      <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="2" />
      <rect x="13" y="3.5" width="7.5" height="7.5" rx="2" />
      <rect x="3.5" y="13" width="7.5" height="7.5" rx="2" />
      <rect x="13" y="13" width="7.5" height="7.5" rx="2" />
    </>
  ),
}
