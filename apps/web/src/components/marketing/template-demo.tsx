import { TEMPLATES } from '@/lib/templates/catalog'
import { TemplateExample } from './template-example'
import { BookingTemplateDemo } from './booking-template-demo'
import { DispatchDemo } from '@/components/builder/v2/dispatch-demo'
import { ProjectsDemo } from '@/components/builder/v2/projects-demo'
import { SupportDemo } from '@/components/builder/v2/support-demo'
import { ProkatDemo } from '@/components/builder/v2/prokat-demo'
import { ServiceDemo } from '@/components/builder/v2/service-demo'
import { FlowerDemo } from '@/components/builder/v2/flower-demo'
import { CrmDemo } from '@/components/builder/v2/crm-demo'
import { InventoryDemo } from '@/components/builder/v2/inventory-demo'
import { StarterPreviewStage } from './starter-preview-stage'
import { StarterPreviewById } from './starter-preview'
import { galleryManagerRole } from '@/lib/templates/gallery-preview'

export const TEMPLATE_DEMO_IDS = TEMPLATES.map(template => template.id)
export function TemplateDemo({ id }: { id: string }) {
  if (id === 'salon') return <BookingTemplateDemo />
  if (id === 'zayavki') return <DispatchDemo />
  if (id === 'proekty') return <StarterPreviewStage><ProjectsDemo /></StarterPreviewStage>
  if (id === 'podderzhka') return <SupportDemo />
  if (id === 'prokat') return <StarterPreviewStage><ProkatDemo /></StarterPreviewStage>
  if (id === 'service') return <StarterPreviewStage><ServiceDemo /></StarterPreviewStage>
  if (id === 'cvety') return <StarterPreviewStage><FlowerDemo /></StarterPreviewStage>
  if (id === 'crm') return <StarterPreviewStage><CrmDemo /></StarterPreviewStage>
  if (id === 'sklad') return <StarterPreviewStage><InventoryDemo /></StarterPreviewStage>
  if (galleryManagerRole(id)) return <StarterPreviewStage><StarterPreviewById id={id} /></StarterPreviewStage>
  return <div className="space-y-5"><TemplateExample id={id} /></div>
}
