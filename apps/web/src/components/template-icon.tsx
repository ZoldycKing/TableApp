import type { ComponentType } from 'react'
import {
  IconBuilding,
  IconBuildingEstate,
  IconBuildingFactory2,
  IconBuildingWarehouse,
  IconClipboardList,
  IconFlower,
  IconHeadset,
  IconIdBadge2,
  IconLayoutKanban,
  IconMotorbike,
  IconScissors,
  IconShoppingBag,
  IconTruck,
} from '@tabler/icons-react'
import styles from './template-icon.module.css'

type Glyph = ComponentType<{ size?: number | string; stroke?: number; 'aria-hidden'?: boolean | 'true' | 'false' }>

const ICONS: Record<string, Glyph> = {
  shop: IconShoppingBag,
  salon: IconScissors,
  service: IconHeadset,
  prokat: IconMotorbike,
  field: IconClipboardList,
  estate: IconBuildingEstate,
  delivery: IconTruck,
  crm: IconIdBadge2,
  projects: IconLayoutKanban,
  warehouse: IconBuildingWarehouse,
  production: IconBuildingFactory2,
  flowers: IconFlower,
}

const ALIAS: Record<string, string> = {
  zakazy: 'shop',
  katalog: 'shop',
  salon: 'salon',
  service: 'service',
  prokat: 'prokat',
  zayavki: 'field',
  podderzhka: 'service',
  nedvizhimost: 'estate',
  dostavka: 'delivery',
  crm: 'crm',
  proekty: 'projects',
  sklad: 'warehouse',
  cvety: 'flowers',
  proizvodstvo: 'production',
  portal: 'crm',
}

/** Kit plate + Tabler glyph — themed with --sc-*, no sage fills. */
export function TemplateIcon({ id, className = 'size-14' }: { id: string; className?: string }) {
  const key = ALIAS[id] ?? id
  const Icon = ICONS[key] ?? IconBuilding
  const sizeMatch = /\bsize-(\d+)\b/.exec(className)
  const box = sizeMatch ? Number(sizeMatch[1]) * 4 : 56
  const glyph = Math.max(18, Math.round(box * 0.5))
  return (
    <span
      data-icon-plate=""
      className={`${styles.plate} ${className}`.trim()}
      style={{ width: box, height: box }}
      aria-hidden="true"
    >
      <Icon size={glyph} stroke={1.75} aria-hidden />
    </span>
  )
}
