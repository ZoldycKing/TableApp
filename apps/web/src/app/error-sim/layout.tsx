import type { ReactNode } from 'react'

export const metadata = {
  title: 'Проверка ошибки',
  robots: { index: false, follow: false },
}

export default function ErrorSimLayout({ children }: { children: ReactNode }) {
  return children
}
