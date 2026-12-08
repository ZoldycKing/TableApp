import { describe, expect, it } from 'vitest'
import { STARTER_TEMPLATES } from './catalog'
import { everyStarterGalleryPreviewHasScreens, galleryPreviewScreenCount } from './gallery-preview'

describe('templates gallery preview screens', () => {
  it('renders at least one screen for every STARTER_TEMPLATES entry', () => {
    const results = everyStarterGalleryPreviewHasScreens()
    expect(results).toHaveLength(STARTER_TEMPLATES.length)
    for (const { id, screens } of results) {
      expect(screens, `${id} must not fall through to «Экран не найден»`).toBeGreaterThan(0)
    }
  })

  it('keeps delivery and production on staff roles instead of the guest catalog', () => {
    expect(galleryPreviewScreenCount('dostavka')).toBeGreaterThan(0)
    expect(galleryPreviewScreenCount('proizvodstvo')).toBeGreaterThan(0)
  })
})
