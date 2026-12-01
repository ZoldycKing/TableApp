import type { CSSProperties } from 'react'
import { APP_MARK_LETTER } from '@tableapp/schema/app-marks'
import { BUILDER_V2_COLORS, builderV2AccentBrandVars } from '@/components/builder/v2/appearance'
import { firstLetter, resolveAppMark } from '@/lib/app-icon'
import { APP_GLYPHS } from './app-icon-glyphs'
import css from './ui.module.css'

export type AppIconSize = 'sm' | 'md' | 'xl' | 'lg'

/**
 * Плашка иконки приложения или таблицы. Фон — светлый оттенок бренда, знак — бренд-цвет.
 * Без `accent` тайл берёт бренд окружения (Scatta по умолчанию, или цвет приложения).
 */
export function AppIcon({ mark, name, templateId, accent, size = 'md', label }: {
  mark?: string | null
  name: string
  templateId?: string | null
  accent?: string
  size?: AppIconSize
  /** Для декоративного знака не нужен; задайте, если значок несёт смысл сам по себе. */
  label?: string
}) {
  const resolved = resolveAppMark(mark, { name, templateId })
  const tint = accent && accent in BUILDER_V2_COLORS ? builderV2AccentBrandVars(accent as keyof typeof BUILDER_V2_COLORS) : null
  const style = tint ? {
    '--tile-soft': tint['--sc-brand-soft'],
    '--tile-text': tint['--sc-brand-text'],
    '--tile-soft-night': tint['--sc-brand-night-soft'],
    '--tile-text-night': tint['--sc-brand-night-text'],
  } as CSSProperties : undefined
  const letter = resolved === APP_MARK_LETTER
  return (
    <span
      className={css.appTile}
      data-size={size}
      data-kind={letter ? 'letter' : 'glyph'}
      data-tint={tint ? '' : undefined}
      style={style}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {letter ? firstLetter(name) : <svg viewBox="0 0 24 24" focusable="false">{APP_GLYPHS[resolved]}</svg>}
    </span>
  )
}
