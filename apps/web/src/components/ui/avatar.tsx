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
export function Avatar({ id, size = 32, fill = false, label }: { id: string; size?: number; fill?: boolean; label?: string }) {
  const initials = avatarInitials(label, id)
  const fontSize = Math.max(10, Math.round((fill ? 32 : size) * 0.38))
  return (
    <span
      className={css.avatar}
      data-tone={toneOf(id)}
      style={fill ? { width: '100%', height: '100%', fontSize } : { width: size, height: size, fontSize }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className={css.avatarInitials} aria-hidden>{initials}</span>
    </span>
  )
}
