'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { signOutStaffEverywhereAction } from '@/app/auth-actions'
import { Button } from '@/components/ui/button'

/** Сотруднику хватает одной кнопки: телефон потерян — закрыть везде. */
export function StaffSignOut() {
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      loading={pending}
      onClick={() =>
        startTransition(async () => {
          await signOutStaffEverywhereAction()
          router.push('/login')
        })
      }
    >
      Выйти везде
    </Button>
  )
}
