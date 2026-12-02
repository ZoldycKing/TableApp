'use client'

import Link from 'next/link'
import { Button } from '@/components/ui'
import { Logo } from '@/components/marketing/logo'
import styles from '@/components/marketing/elaya/content-pages.module.css'

/**
 * Что человек видит, когда страница не собралась.
 *
 * Без этого файла Next показывает собственную заглушку: по-английски,
 * без выхода и без намёка, что делать. Для сайта, который продают, это хуже,
 * чем сама ошибка.
 *
 * Правила здесь три.
 *
 * Первое: **не рассказывать подробности**. `error.message` в рабочей сборке
 * Next и так заменяет на общий текст, но показывать его всё равно нельзя —
 * в тексте ошибки оказываются имена таблиц, адреса и куски запросов.
 * Человеку они не помогут, а чужому — помогут.
 *
 * Второе: **предложить повтор**. Большая часть таких отказов — разовые:
 * оборвалось соединение с базой, не дождались ответа. `reset()` перерисовывает
 * ветку заново, и это дешевле перезагрузки всей страницы.
 *
 * Третье: **не зависеть ни от чего**. Ни базы, ни сессии, ни общей оболочки
 * сайта: страница ошибки, которой для показа нужен работающий сервер, —
 * это вторая ошибка поверх первой. Поэтому здесь только разметка и ссылки.
 * Шрифты и токены наследуются от корневого layout.
 */
export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className={styles.errorPage}>
      <Link href="/" className={styles.errorBrand} aria-label="Scatta — на главную">
        <Logo height={28} />
      </Link>
      <h1>Страница не открылась</h1>
      <p>
        Что-то не сработало на нашей стороне. Данные это не затронуло — попробуйте ещё раз.
      </p>

      <div className={styles.errorActions}>
        <Button type="button" onClick={reset} className={styles.errorAction}>
          Попробовать снова
        </Button>
        <Button href="/" variant="secondary" className={styles.errorAction}>
          На главную
        </Button>
      </div>
    </main>
  )
}
