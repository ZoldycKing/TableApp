'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { signOutAppAction } from '@/app/auth-actions'
import { Avatar } from '@/components/ui/avatar'
import css from './flower-cabinet-chrome.module.css'

function firstName(raw: string) {
  const name = raw.trim()
  if (!name) return 'Клиент'
  return name.split(/\s+/)[0] || name
}

/** Desktop/mobile account chip for the flower client cabinet (initials + name + Выйти). */
export function FlowerCabinetUser({
  name,
  email,
}: {
  name?: string | null
  email?: string | null
}) {
  const router = useRouter()
  const label = firstName(name || '') || (email ? email.split('@')[0] : undefined) || 'Клиент'
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = useId()
  const [pos, setPos] = useState({ top: 0, right: 0 })

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (event.target instanceof Node && trigger.current?.contains(event.target)) return
      const menu = document.getElementById(menuId)
      if (menu && event.target instanceof Node && menu.contains(event.target)) return
      setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, menuId])

  const toggle = () => {
    if (!trigger.current) {
      setOpen(value => !value)
      return
    }
    const rect = trigger.current.getBoundingClientRect()
    setPos({ top: rect.bottom + 8, right: Math.max(8, window.innerWidth - rect.right) })
    setOpen(value => !value)
  }

  const logout = () => {
    if (busy) return
    setBusy(true)
    void signOutAppAction().then(() => {
      setOpen(false)
      router.refresh()
      window.location.href = window.location.pathname + '?login=1'
    }).finally(() => setBusy(false))
  }

  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={css.chip}
        data-flower-cabinet-user
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-label={`Аккаунт, ${label}`}
        onClick={toggle}
      >
        <Avatar id={email || label} label={label} size={32} />
        <span className={css.chipName}>{label}</span>
      </button>
      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              id={menuId}
              className={css.menu}
              role="menu"
              style={{ top: pos.top, right: pos.right }}
            >
              <button type="button" role="menuitem" disabled={busy} onClick={logout}>
                Выйти
              </button>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
