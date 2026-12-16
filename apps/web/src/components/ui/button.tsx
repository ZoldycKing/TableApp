import Link from 'next/link'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import css from './ui.module.css'

/** Product roles share one radius/height per size. `brand` is the black pill for landing/cabinet CTA only. */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'danger-ghost' | 'brand'

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  href,
  type = 'button',
  disabled,
  className,
  ...props
}: {
  children: ReactNode
  variant?: ButtonVariant
  size?: 'md' | 'sm'
  loading?: boolean
  href?: string
  type?: 'button' | 'submit'
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'>) {
  const data = {
    'data-variant': variant,
    'data-size': size,
    'data-loading': loading || undefined,
  }
  const isDisabled = Boolean(disabled || loading)
  const classes = [css.button, className].filter(Boolean).join(' ')
  if (href && !isDisabled) {
    const { 'aria-label': ariaLabel, title, id, tabIndex } = props
    return (
      <Link
        href={href}
        className={classes}
        {...data}
        aria-label={ariaLabel}
        title={title}
        id={id}
        tabIndex={tabIndex}
      >
        {children}
      </Link>
    )
  }
  return (
    <button type={type} className={classes} {...data} disabled={isDisabled} aria-busy={loading || undefined} {...props}>
      {children}
    </button>
  )
}
