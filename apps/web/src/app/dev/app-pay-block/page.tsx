import { notFound } from 'next/navigation'
import { PayBlockDemo } from './demo-client'
import { PRIVATE_PAGE } from '@/lib/seo'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Dev · Блок Оплатить', ...PRIVATE_PAGE }

/**
 * Экраны C2 для скриншотов: свойства в конструкторе и карточка в опубликованном приложении.
 * В production скрыто.
 */
export default async function DevAppPayBlockPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string }>
}) {
  if (process.env.NODE_ENV === 'production') notFound()
  const { state } = await searchParams
  return <PayBlockDemo state={state} />
}
