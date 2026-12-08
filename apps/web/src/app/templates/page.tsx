import Link from 'next/link'
import { IconArrowUpRight } from '@tabler/icons-react'
import { AppChrome } from '@/components/app-chrome'
import { MarketingShell } from '@/components/marketing/blocks'
import { TemplateGallery } from '@/components/template-gallery'
import { ShopTemplateDemo } from '@/components/marketing/shop-template-demo'
import { BookingTemplateDemo } from '@/components/marketing/booking-template-demo'
import { StarterPreviewStage } from '@/components/marketing/starter-preview-stage'
import { StarterPreview } from '@/components/marketing/starter-preview'
import { SupportDemo } from '@/components/builder/v2/support-demo'
import { DispatchDemo } from '@/components/builder/v2/dispatch-demo'
import { ProjectsDemo } from '@/components/builder/v2/projects-demo'
import { ProkatDemo } from '@/components/builder/v2/prokat-demo'
import { ServiceDemo } from '@/components/builder/v2/service-demo'
import { FlowerDemo } from '@/components/builder/v2/flower-demo'
import { CrmDemo } from '@/components/builder/v2/crm-demo'
import { InventoryDemo } from '@/components/builder/v2/inventory-demo'
import { TemplateShowcase } from '@/components/marketing/elaya/template-showcase'
import { templateCardCopy } from '@/lib/templates/card-copy'
import { galleryManagerRole } from '@/lib/templates/gallery-preview'
import { templateExampleFromDefinition } from '@/lib/templates/presentation'
import { findStarter, findTemplate, STARTER_TEMPLATES } from '@/lib/templates/catalog'
import { pageMetadata } from '@/lib/seo'
import { currentMember, listMemberships } from '@/lib/session'
import { templateStart } from '@/lib/site'
import styles from '@/components/marketing/elaya/inner-pages.module.css'

export const dynamic = 'force-dynamic'
export const metadata = pageMetadata({ path: '/templates', title: 'Готовые приложения под вашу задачу', description: 'Выберите шаблон для продаж, записи, ремонта, выездов, склада или производства. Посмотрите рабочие экраны и начните со своими данными.' })

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<{ take?: string; preview?: string; view?: string; device?: string }> }) {
  const [member, { take, preview, view, device }] = await Promise.all([currentMember(), searchParams])
  const chosen = findStarter(take)?.id ?? null
  const compatibilityTemplate = take === 'portal' ? findTemplate('portal') : undefined
  if (member && take) return <AppChrome member={{ email: member.email, workspaceName: member.workspaceName, role: member.role }} memberships={await listMemberships(member.userId)} activeWorkspaceId={member.workspaceId}>
    <main className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-6 sm:py-10"><h1 className="text-2xl font-semibold tracking-tight text-ink">Выберите шаблон</h1><div className="mt-5"><TemplateGallery key={chosen ?? compatibilityTemplate?.id ?? 'default'} templates={[...STARTER_TEMPLATES]} chosen={chosen} compatibilityTemplate={compatibilityTemplate} /></div><p className="mt-6 text-sm leading-6 text-ink-soft">Уже есть приложение? <Link href="/apps" className="rounded font-medium text-accent-700 underline underline-offset-4">Добавить возможность в его настройках</Link></p></main>
  </AppChrome>
  const selected = STARTER_TEMPLATES.find(item => item.id === preview) ?? STARTER_TEMPLATES[0]!
  const example = templateExampleFromDefinition(selected)
  const phone = device === 'phone'
  return <MarketingShell signedIn={Boolean(member)} headerCta="secondary"><div className={`${styles.page} ${styles.templatesPage}`}>
    <header className={styles.templateIntro}><h1>Готовые приложения</h1><p>Выберите задачу и попробуйте приложение на примере. Затем добавьте свои данные.</p></header>
    <span id="client-apps" /><span id="internal-tools" />
    <TemplateShowcase templates={STARTER_TEMPLATES.map(item => ({ id:item.id, name:item.name, ...templateCardCopy(item), features:[...templateCardCopy(item).features] }))} selectedId={selected.id} canInstall={Boolean(member)} startHref={templateStart(selected.id, Boolean(member))}
      preview={galleryPreview(selected.id, example, view, phone)} />
    <div className={styles.templateAfter}><p>Внутри учебные примеры. Свои данные добавите во время настройки.</p><Link href={member ? '/import' : '/login?next=%2Fimport'} className={styles.textLink}>Начать со своей таблицы<IconArrowUpRight size={18} stroke={1.75} aria-hidden /></Link></div>
  </div></MarketingShell>
}

function galleryPreview(
  id: string,
  example: ReturnType<typeof templateExampleFromDefinition>,
  view: string | undefined,
  phone: boolean,
) {
  // Demos with their own TemplateDemoStage keep the URL phone flag.
  if (id === 'zakazy') return <ShopTemplateDemo example={example} path="/templates" view={view} device={phone ? 'phone' : undefined} />
  if (id === 'salon') return <BookingTemplateDemo example={example} phone={phone} view={view} />
  if (id === 'podderzhka') return <SupportDemo view={view} phone={phone} />
  if (id === 'zayavki') return <DispatchDemo view={view} phone={phone} />
  // StarterPreviewStage owns PhoneMockup; keep BuilderV2AppFrame at desktop width inside the stage.
  if (id === 'proekty') return <StarterPreviewStage key={id} initialPhone={phone}><ProjectsDemo view={view} /></StarterPreviewStage>
  if (id === 'prokat') return <StarterPreviewStage key={id} initialPhone={phone}><ProkatDemo view={view} /></StarterPreviewStage>
  if (id === 'service') return <StarterPreviewStage key={id} initialPhone={phone}><ServiceDemo view={view} /></StarterPreviewStage>
  if (id === 'cvety') return <StarterPreviewStage key={id} initialPhone={phone}><FlowerDemo /></StarterPreviewStage>
  if (id === 'crm') return <StarterPreviewStage key={id} initialPhone={phone}><CrmDemo /></StarterPreviewStage>
  if (id === 'sklad') return <StarterPreviewStage key={id} initialPhone={phone}><InventoryDemo /></StarterPreviewStage>
  const forced = galleryManagerRole(id)
  return <StarterPreviewStage key={id} initialPhone={phone}><StarterPreview example={example} role={forced} /></StarterPreviewStage>
}
