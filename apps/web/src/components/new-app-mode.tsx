'use client'

import { useRouter } from 'next/navigation'
import { Segmented } from '@/components/ui'
import css from './apps-workspace.module.css'

/** Builder vs tables create mode — kit Segmented, not platform link pills. */
export function NewAppMode({ mode }: { mode: 'tables' | 'blank' }) {
  const router = useRouter()
  return (
    <div className={css.mode}>
      <Segmented
        label="Способ создания"
        value={mode}
        fullWidth
        onValue={(value) => router.push(value === 'blank' ? '/apps/new?builder=1' : '/apps/new')}
        options={[
          { value: 'tables', label: 'Из таблиц' },
          { value: 'blank', label: 'С нуля' },
        ]}
      />
    </div>
  )
}
