import { useId, type InputHTMLAttributes, type ReactNode } from 'react'
import css from './ui.module.css'

export function TextField({
  label, hint, error, mono = false, labelHidden = false, id, className, ...props
}: {
  label: string
  hint?: string
  error?: string
  mono?: boolean
  /** Keep the name for assistive tech without printing it above the field. */
  labelHidden?: boolean
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & { id?: string }) {
  const generatedId = useId()
  const fieldId = id ?? props.name ?? generatedId
  const hintId = `${fieldId}-hint`
  const describedBy = hint || error ? hintId : undefined
  return (
    <div className={css.stack}>
      <label className={labelHidden ? css.srOnly : css.label} htmlFor={fieldId}>{label}</label>
      <input
        id={fieldId}
        className={[css.field, mono ? css.mono : '', className].filter(Boolean).join(' ')}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {hint || error ? <span className={error ? css.errorHint : css.hint} id={hintId}>{error || hint}</span> : null}
    </div>
  )
}

export function FieldLabel({ children }: { children: ReactNode }) {
  return <span className={css.label}>{children}</span>
}
