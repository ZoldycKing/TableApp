'use client'

import { plexSans } from './fonts'

/**
 * Последний рубеж: отказ в самой оболочке страницы.
 *
 * Обычная страница ошибки (`error.tsx`) живёт внутри общей разметки — и если
 * сломалась она сама, показать её нечем. Этот файл заменяет документ целиком,
 * поэтому в нём свои `<html>` и `<body>` и ни одного чужого компонента.
 *
 * Стили тоже свои: таблица стилей могла не загрузиться. Kit-шрифт подключаем
 * через тот же localFont, что и корневой layout. Токены — inline на :root,
 * чтобы страница читалась без globals.css.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="ru" className={plexSans.variable}>
      <body className={plexSans.className} style={{ margin: 0, minHeight: '100vh', background: 'var(--sc-bg-page)', color: 'var(--sc-text)' }}>
        <style>{`
          :root {
            color-scheme: light dark;
            --sc-bg-page: light-dark(#F6F4EF, #16171A);
            --sc-text: light-dark(#141516, #ECECEE);
            --sc-text-2: light-dark(#2B2D30, #A1A1AA);
            --sc-border: light-dark(#E3E3DF, #2C2D33);
            --sc-accent: #266DF0;
            --sc-on-accent: #FFFFFF;
            --sc-radius-md: 10px;
          }
          body {
            font-family: var(--font-scatta-sans), "IBM Plex Sans", system-ui, sans-serif;
            -webkit-font-smoothing: antialiased;
          }
          .ge {
            margin: 0 auto;
            display: flex;
            min-height: 100vh;
            width: 100%;
            max-width: 560px;
            flex-direction: column;
            justify-content: center;
            padding: 64px 24px;
            text-align: center;
          }
          .ge a.brand {
            display: inline-flex;
            align-self: center;
            align-items: center;
            gap: 0.45em;
            margin-bottom: 32px;
            color: inherit;
            text-decoration: none;
            font-weight: 600;
            font-size: 1.25rem;
            letter-spacing: -0.03em;
            line-height: 1;
          }
          .ge h1 {
            margin: 0;
            font-size: 1.875rem;
            line-height: 1.2;
            font-weight: 600;
            letter-spacing: -0.03em;
          }
          .ge p {
            margin: 20px 0 0;
            color: var(--sc-text-2);
            font-size: 1rem;
            line-height: 1.5;
          }
          .ge .actions {
            display: grid;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
            gap: 12px;
            width: 100%;
            max-width: 24rem;
            margin: 36px auto 0;
          }
          .ge .actions button,
          .ge .actions a {
            box-sizing: border-box;
            display: inline-flex;
            align-items: center;
            justify-content: center;
            min-height: 42px;
            min-width: 0;
            padding: 0 1.125rem;
            border: 0;
            border-radius: var(--sc-radius-md);
            background: var(--sc-accent);
            color: var(--sc-on-accent);
            font: inherit;
            font-size: 0.90625rem;
            font-weight: 500;
            text-decoration: none;
            cursor: pointer;
            white-space: nowrap;
            width: 100%;
          }
          .ge .actions a {
            background: transparent;
            color: var(--sc-text);
            box-shadow: inset 0 0 0 1px var(--sc-border);
          }
        `}</style>
        <main className="ge">
          <a href="/" className="brand" aria-label="Scatta — на главную">
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden>
              <rect x="2" y="2" width="9" height="9" rx="2.2" fill="currentColor" />
              <rect x="13" y="2" width="9" height="9" rx="2.2" fill="currentColor" />
              <rect x="2" y="13" width="9" height="9" rx="2.2" fill="currentColor" />
              <rect x="13" y="13" width="9" height="9" rx="4.5" fill="var(--sc-accent)" />
            </svg>
            <span aria-hidden>Scatta</span>
          </a>
          <h1>Сайт сейчас не открывается</h1>
          <p>
            Что-то не сработало на нашей стороне. Данные это не затронуло — попробуйте ещё раз
            или зайдите чуть позже.
          </p>
          <div className="actions">
            <button type="button" onClick={reset}>Попробовать снова</button>
            <a href="/">На главную</a>
          </div>
        </main>
      </body>
    </html>
  )
}
