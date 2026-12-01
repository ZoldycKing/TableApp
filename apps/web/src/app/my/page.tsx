import { redirect } from 'next/navigation'
import { appsForStaff, businessesForClient } from '@/app/auth-actions'
import { MyHome } from '@/components/my-home'
import { currentStaffEmail } from '@/lib/app-session'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'

/*
 * В поиске этой странице делать нечего: за ней рабочее пространство.
 * Запрет в robots.txt обход закрывает, но не индексацию — адрес, на который
 * кто-то сослался, попадает в выдачу и без обхода. Отказ говорится здесь.
 */
export const metadata = { title: 'Мои приложения', ...PRIVATE_PAGE }

/**
 * Platform account home.
 *
 * Working apps (owner/staff) stay in «Ваши приложения». Client activity is a
 * separate «Где вы клиент» list: business name + logo/icon + link only — never
 * orders, statuses, messages or counts from those businesses.
 */
export default async function MyAppsPage() {
  const email = await currentStaffEmail()
  if (!email) redirect('/login')

  const mine = await appsForStaff(email)
  const clientBusinesses = await businessesForClient(email)

  return <MyHome email={email} apps={mine} clientBusinesses={clientBusinesses} />
}
