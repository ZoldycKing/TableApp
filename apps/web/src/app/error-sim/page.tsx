'use client'

import ErrorPage from '../error'

/**
 * Стабильный экран `error.tsx` для скринов аудита.
 * В индексе не нужен; роботам закрыт через layout/metadata ниже нельзя —
 * client page, поэтому robots задаём через соседний layout.
 */
export default function ErrorSimPage() {
  return <ErrorPage error={Object.assign(new Error('Simulated failure'), { digest: 'audit' })} reset={() => {}} />
}
