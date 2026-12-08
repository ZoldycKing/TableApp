import { DeferredTemplatePreview } from '@/components/marketing/deferred-preview'
import { templateAppPreview, templatePreviewRole } from '@/lib/templates/app-preview'
import { galleryManagerRole } from '@/lib/templates/gallery-preview'
import { templateExample, type templateExample as TemplateExampleFn } from '@/lib/templates/presentation'
import styles from '@/components/marketing/elaya/inner-pages.module.css'

type Example = ReturnType<typeof TemplateExampleFn>

/** Interactive v1 runtime preview for the templates gallery. */
export function StarterPreview({ example, role }: { example: Example; role?: string }) {
  const previewRole = role ?? templatePreviewRole(example)
  const initial = templateAppPreview(example, previewRole)
  initial.runtime.app.theme.accent = 'scatta'
  const signedIn = previewRole === 'guest' && (example.app.customer || example.app.booking)
    ? templateAppPreview(example, 'client', 'irina@example.com', 'Ирина')
    : null
  if (signedIn) signedIn.runtime.app.theme.accent = 'scatta'
  return <div className={styles.runtimeTheme}><DeferredTemplatePreview initial={initial} signedIn={signedIn} /></div>
}

export function StarterPreviewById({ id }: { id: string }) {
  const example = templateExample(id)
  return <StarterPreview example={example} role={galleryManagerRole(id)} />
}
