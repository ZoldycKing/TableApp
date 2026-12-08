import css from './ui.module.css'

function toneOf(seed: string) {
  let hash = 0
  for (let index = 0; index < seed.length; index += 1) hash = (hash * 33 + seed.charCodeAt(index)) >>> 0
  return String(hash % 6)
}

/** 1–2 буквы из имени; без имени — из id. */
export function avatarInitials(label?: string, id = '') {
  const source = (label || id || '?').trim()
  const parts = source.split(/[\s._@-]+/).filter(Boolean)
  if (parts.length >= 2) {
    const first = parts[0]!.charAt(0)
    const second = parts[1]!.charAt(0)
    return `${first}${second}`.toLocaleUpperCase('ru-RU')
  }
  return source.slice(0, 2).toLocaleUpperCase('ru-RU')
}

/**
 * Круг с инициалами на спокойном тоне kit.
 * Один и тот же seed даёт один тон; фото пока нет — только инициалы.
 */
export function Avatar({
  id, size = 32, fill = false, label, className, neutral = false,
}: {
  id: string
  size?: number
  fill?: boolean
  label?: string
  className?: string
  /** Product/catalog placeholders: grey circle, no tinted kit tones. */
  neutral?: boolean
}) {
  const initials = avatarInitials(label, id)
  const box = fill ? 32 : size
  // Keep two Cyrillic glyphs inside small circles (22px table chips).
  const fontSize = Math.max(9, Math.min(14, Math.round(box * (box <= 24 ? 0.34 : 0.38))))
  return (
    <span
      className={[css.avatar, className].filter(Boolean).join(' ')}
      data-tone={neutral ? 'neutral' : toneOf(id)}
      style={fill ? { width: '100%', height: '100%', fontSize } : { width: size, height: size, fontSize, flexShrink: 0 }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className={css.avatarInitials} aria-hidden>{initials}</span>
    </span>
  )
}
