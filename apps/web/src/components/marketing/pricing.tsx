import { IconCheck } from '@tabler/icons-react'
import { Button, ruPlural } from '@/components/ui'
import styles from './elaya/pricing.module.css'
import { PLAN_ORDER, PLANS, type Plan } from '@tableapp/schema'

/**
 * Тарифы на сайте.
 *
 * Считаются из той же конфигурации, по которой работают ограничения
 * в продукте: [plans.ts](packages/schema/src/plans.ts). Второй список
 * с ценами здесь был, и он разошёлся с правдой — сайт обещал тысячу строк
 * на пробу, а продукт давал две тысячи и называл тариф иначе. Человек
 * замечает это на странице расхода, и это худшее место для такой встречи.
 */

const money = new Intl.NumberFormat('ru-RU')

function priceOf(plan: Plan): string {
  return plan.monthlyPrice === 0 ? 'бесплатно' : `${money.format(plan.monthlyPrice)} ₽`
}

/** Мегабайты и гигабайты словами: «262 144 000 байт» не значит ничего. */
export function filesOf(bytes: number): string {
  const gb = bytes / 1024 ** 3
  return gb >= 1 ? `${money.format(Math.round(gb))} ГБ файлов` : `${Math.round(bytes / 1024 ** 2)} МБ файлов`
}

/** Что входит в тариф — четырьмя строками, в том же порядке, что и учёт. */
export function limitsOf(plan: Plan): string[] {
  const apps = plan.limits.publishedApps
  const tables = plan.limits.tables
  return [
    `${money.format(plan.limits.rows)} ${ruPlural(plan.limits.rows, 'строка', 'строки', 'строк')}`,
    `${apps} ${ruPlural(apps, 'опубликованное приложение', 'опубликованных приложения', 'опубликованных приложений')}`,
    `${tables} ${ruPlural(tables, 'таблица', 'таблицы', 'таблиц')}`,
    filesOf(plan.limits.fileBytes),
  ]
}

export function Pricing({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <div>
      <p className={styles.availability}>
        Сейчас доступен бесплатный тариф без ограничения по времени. Платные тарифы пока нельзя подключить, их цены предварительные.
      </p>
      <div className={styles.grid}>
        {PLAN_ORDER.map(id => {
          const plan = PLANS[id]
          const free = plan.monthlyPrice === 0
          return (
            <article className={styles.card} data-free={free} key={id}>
              <h2>{plan.name}</h2>
              <p className={styles.price}>{free ? '0 ₽' : priceOf(plan)}</p>
              <p className={styles.period}>в месяц за пространство</p>
              <p className={styles.fit}>{plan.fit}</p>
              <ul>
                {[...limitsOf(plan), 'Без платы за каждого человека'].map(line => (
                  <li key={line}>
                    <IconCheck size={16} stroke={1.75} aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
              {free ? (
                <Button className={styles.cta} href={signedIn ? '/app' : '/login'}>
                  Начать бесплатно
                </Button>
              ) : (
                <Button
                  className={styles.cta}
                  variant="secondary"
                  href={`mailto:hello@tableapp.ru?subject=${encodeURIComponent(`Тариф «${plan.name}»`)}`}
                >
                  Обсудить тариф
                </Button>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
