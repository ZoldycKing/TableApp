import Link from 'next/link'
import { MarketingShell, PrimaryLink, SecondaryLink } from '@/components/marketing/blocks'
import { SOLUTIONS } from '@/lib/solutions'
import { TemplateIcon } from '@/components/template-icon'
import styles from '@/components/marketing/elaya/content-pages.module.css'

export const metadata = {
  title: 'Страница не найдена',
  // Ошибочный адрес в поиске не нужен никому.
  robots: { index: false, follow: false },
}

/**
 * Страница, которой нет.
 *
 * Не заглушка на чёрном фоне, а обычная страница сайта: человек сюда попадает
 * по старой ссылке или опечатке, и ему нужно не извинение, а дорога дальше.
 *
 * Ничего не спрашивает у сервера: ни сессии, ни базы. Страница ошибки, которая
 * сама зависит от работающей базы, — это вторая ошибка поверх первой.
 */
export default function NotFound() {
  return (
    <MarketingShell signedIn={false} headerCta="secondary">
      <section className={styles.notFound}>
        <p className={styles.notFoundCode}>404</p>
        <h1>Такой страницы нет</h1>
        <p className={styles.notFoundLead}>
          Проверьте адрес или вернитесь на главную.
        </p>

        <div className={styles.notFoundActions}>
          <PrimaryLink href="/">На главную</PrimaryLink>
          <SecondaryLink href="/templates">Шаблоны</SecondaryLink>
        </div>

        <div className={styles.notFoundMore}>
          <h2>Куда обычно шли</h2>
          <div className={styles.notFoundGrid}>
            {SOLUTIONS.map((solution) => (
              <Link
                key={solution.slug}
                href={`/solutions/${solution.slug}`}
                className={styles.notFoundCard}
              >
                <TemplateIcon id={solution.templateId ?? 'portal'} className="size-10" />
                <span>{solution.name}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </MarketingShell>
  )
}
