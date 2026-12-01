import css from './ui.module.css'

export function Skeleton({
  width = '100%',
  height = 16,
  shape = 'rect',
  label = 'Загрузка',
}: {
  width?: number | string
  height?: number | string
  shape?: 'rect' | 'circle' | 'pill'
  label?: string
}) {
  return (
    <span
      className={css.skeleton}
      data-shape={shape}
      role="status"
      aria-label={label}
      style={{ width, height }}
    />
  )
}
