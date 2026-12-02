'use client'

import { XIcon } from '@phosphor-icons/react'
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import css from './ui.module.css'

type Tone = 'neutral' | 'info' | 'wait' | 'ok' | 'bad'

export type ToastAction = { label: string; run: () => void }

type ToastItem = {
  id: string
  message: string
  tone: Tone
  action?: ToastAction
  lifetimeMs: number
}

type ToastApi = {
  push: (message: string, tone?: Tone, action?: ToastAction, lifetimeMs?: number) => void
  clear: () => void
}

const ToastContext = createContext<ToastApi | null>(null)

export function useToast() {
  const api = useContext(ToastContext)
  if (!api) throw new Error('useToast needs ToastProvider')
  return api
}

const TOAST_LIFETIME_MS = 4000
/** Тост с «Отменить» живёт дольше: успеть нажать — главная причина его показать. */
const TOAST_ACTION_LIFETIME_MS = 5000

export function ToastProvider({ children, placement = 'bottom' }: { children: ReactNode; placement?: 'bottom' | 'top' }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((message: string, tone: Tone = 'info', action?: ToastAction, lifetimeMs?: number) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const lifetime = lifetimeMs ?? (action ? TOAST_ACTION_LIFETIME_MS : TOAST_LIFETIME_MS)
    setItems(current => [...current, { id, message, tone, action, lifetimeMs: lifetime }])
  }, [])
  const dismiss = useCallback((id: string) => {
    setItems(current => current.filter(item => item.id !== id))
  }, [])
  const clear = useCallback(() => setItems([]), [])
  const api = useMemo(() => ({ push, clear }), [push, clear])
  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastHost items={items} onDismiss={dismiss} placement={placement} />
    </ToastContext.Provider>
  )
}

function ToastHost({ items, onDismiss, placement }: { items: ToastItem[]; onDismiss: (id: string) => void; placement: 'bottom' | 'top' }) {
  if (typeof document === 'undefined' || items.length === 0) return null
  return createPortal(
    <div className={css.toastHost} data-placement={placement} aria-live="polite">
      {items.map(item => <Toast key={item.id} item={item} onDismiss={onDismiss} />)}
    </div>,
    document.body,
  )
}

function Toast({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const labelId = useId()
  useEffect(() => {
    const timer = window.setTimeout(() => onDismiss(item.id), item.lifetimeMs)
    return () => window.clearTimeout(timer)
  }, [item.id, item.lifetimeMs, onDismiss])
  return (
    <div className={css.toast} data-tone={item.tone} role="status" aria-labelledby={labelId}>
      <div className={css.toastBody} id={labelId}>{item.message}</div>
      {item.action ? (
        <button
          type="button"
          className={css.toastAction}
          onClick={() => {
            item.action?.run()
            onDismiss(item.id)
          }}
        >
          {item.action.label}
        </button>
      ) : null}
      <button type="button" className={css.toastClose} aria-label="Закрыть" onClick={() => onDismiss(item.id)}>
        <XIcon size={14} />
      </button>
    </div>
  )
}

/** Standalone toast for demos without wrapping the whole tree. */
export function ToastDemoButton({
  label = 'Показать тост',
  message = 'Сохранено',
  tone = 'ok',
}: {
  label?: string
  message?: string
  tone?: Tone
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => setOpen(false), 4200)
    return () => window.clearTimeout(timer)
  }, [open])
  return (
    <>
      <button type="button" className={css.button} data-variant="primary" data-size="md" onClick={() => setOpen(true)}>{label}</button>
      {open && typeof document !== 'undefined' ? createPortal(
        <div className={css.toastHost} aria-live="polite">
          <div className={css.toast} data-tone={tone} role="status">
            <div className={css.toastBody}>{message}</div>
            <button type="button" className={css.toastClose} aria-label="Закрыть" onClick={() => setOpen(false)}><XIcon size={14} /></button>
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
