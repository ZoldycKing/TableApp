'use client'

import { useState } from 'react'
import type { BusinessProfile } from '@tableapp/schema'
import { BusinessSettings } from '@/components/business-settings'
import css from './apps-workspace.module.css'

export function AppsCompanyTip({
  profile,
  canEdit,
}: {
  profile: BusinessProfile | null
  canEdit: boolean
}) {
  const [open, setOpen] = useState(false)
  if (!canEdit) return null
  const incomplete = !profile?.name?.trim()
  if (!incomplete && !open) return null

  return (
    <div>
      {incomplete || open ? (
        <div className={css.banner} role="note">
          <p className={css.bannerText}>
            {incomplete
              ? 'Заполните название и контакты компании — они появятся в клиентских экранах.'
              : 'Название и контакты компании'}
          </p>
          <button
            type="button"
            className={css.bannerLink}
            onClick={() => setOpen(value => !value)}
            aria-expanded={open}
          >
            {open ? 'Скрыть' : 'Заполнить'}
          </button>
        </div>
      ) : null}
      {open ? (
        <div className={css.companyBody}>
          <BusinessSettings profile={profile} canEdit={canEdit} />
        </div>
      ) : null}
    </div>
  )
}
