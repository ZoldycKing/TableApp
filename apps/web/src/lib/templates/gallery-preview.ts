import { canOpenAppV2Screen, type AppV2, type AppV2Actor } from '@tableapp/schema/app-v2'
import { templateAppPreview } from './app-preview'
import { STARTER_TEMPLATES } from './catalog'
import { templateExample } from './presentation'
import { buildBookingV2App } from './booking-v2'
import { buildCrmV2App } from './crm-v2'
import { buildDispatchV2App } from './dispatch-v2'
import { buildFlowerV2App, hydrateFlowerBouquetRows, isFlowerTemplate } from './flower-v2'
import { buildInventoryV2App } from './inventory-v2'
import { buildProjectsV2App } from './projects-v2'
import { buildProkatV2App } from './prokat-v2'
import { buildServiceV2App } from './service-v2'
import { buildShopV2App } from './shop-v2'
import { buildSupportV2App } from './support-v2'

const owner: AppV2Actor = {
  authenticated: true,
  id: 'demo_owner',
  roleIds: ['owner'],
  email: 'owner@example.invalid',
  name: 'Владелец',
  company: '',
}

/** v1-only gallery entries that must open as staff, not guest/catalog. */
export function galleryManagerRole(id: string): 'director' | 'manager' | undefined {
  if (id === 'proizvodstvo') return 'director'
  if (id === 'dostavka' || id === 'nedvizhimost') return 'manager'
  return undefined
}

function v2VisibleCount(app: AppV2): number {
  return app.screens.filter(screen => canOpenAppV2Screen(app, owner, screen.id)).length
}

function meta(example: ReturnType<typeof templateExample>, name: string, slug: string) {
  return {
    id: example.app.id,
    workspaceId: example.app.workspaceId,
    name,
    slug,
    email: 'owner@example.invalid',
  }
}

/** How many screens the /templates gallery preview exposes for a starter id. */
export function galleryPreviewScreenCount(id: string): number {
  const example = templateExample(id)
  if (id === 'zakazy') return v2VisibleCount(buildShopV2App(example.built, meta(example, 'Магазин', 'zakazy-demo')))
  if (id === 'salon') return v2VisibleCount(buildBookingV2App(example.built, meta(example, 'Салон', 'salon-demo')))
  if (id === 'podderzhka') return v2VisibleCount(buildSupportV2App(example.built, meta(example, 'Поддержка', 'support-demo')))
  if (id === 'zayavki') return v2VisibleCount(buildDispatchV2App(example.built, meta(example, 'Заявки', 'dispatch-demo')))
  if (id === 'proekty') return v2VisibleCount(buildProjectsV2App(example.built, meta(example, 'Проекты', 'proekty-demo')))
  if (id === 'prokat') return v2VisibleCount(buildProkatV2App(example.built, meta(example, 'Прокат', 'prokat-demo')))
  if (id === 'service') return v2VisibleCount(buildServiceV2App(example.built, meta(example, 'Сервис', 'service-demo')))
  if (id === 'cvety') {
    if (isFlowerTemplate(id)) hydrateFlowerBouquetRows(example.built)
    return v2VisibleCount(buildFlowerV2App(example.built, meta(example, 'Цветочный магазин', 'cvety-demo')))
  }
  if (id === 'crm') return v2VisibleCount(buildCrmV2App(example.built, meta(example, 'CRM', 'crm-demo')))
  if (id === 'sklad') return v2VisibleCount(buildInventoryV2App(example.built, meta(example, 'Склад', 'sklad-demo')))
  const role = galleryManagerRole(id) ?? 'manager'
  return templateAppPreview(example, role).runtime.app.screens.length
}

export function everyStarterGalleryPreviewHasScreens(): { id: string; screens: number }[] {
  return STARTER_TEMPLATES.map(template => ({
    id: template.id,
    screens: galleryPreviewScreenCount(template.id),
  }))
}
