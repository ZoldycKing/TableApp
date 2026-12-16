/**
 * Иконки оболочки платформы.
 *
 * Свой маленький набор, а не общий с приложениями: тот список целиком
 * показывается владельцу как выбор иконки для его вкладок, и щит с шестерёнкой
 * там ни к чему — они про нашу навигацию, а не про его дело.
 *
 * Рисунок в том же ключе, что и значки приложений (Tabler outline): холст 24,
 * толщина линии 2, скруглённые концы. Цвета — primary/нейтральные оболочки,
 * не accent бизнеса.
 */

/** Один path или несколько (Tabler часто режет иконку на несколько контуров). */
type IconPaths = string | readonly string[]

const PATHS: Record<string, IconPaths> = {
  phone: 'M7 3.5h10v17H7zM11 17.5h2',
  desktop: 'M3.5 4.5h17v12h-17zM12 16.5v4M8 20.5h8',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2.5M12 16.5v.1',
  home: 'M3.5 10.5 12 3.5l8.5 7M5.5 9v11h13V9M9.5 20v-7h5v7',
  chat: 'M20 12.2c0 3.8-3.6 6.9-8 6.9-1 0-2-.2-2.9-.5L4 20l1.3-3.3A6.5 6.5 0 0 1 4 12.2c0-3.8 3.6-6.9 8-6.9s8 3.1 8 6.9Z',
  /** Tabler Icons (MIT) — table (лист/таблица). */
  table: [
    'M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14z',
    'M3 10h18',
    'M10 3v18',
  ],
  template: 'M4 5.5h16v4H4zM4 13h6.5v6H4zM13.5 13H20v6h-6.5z',
  apps: 'M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z',
  users:
    'M9 11a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 9 11ZM3.5 19.5c0-3 2.5-5 5.5-5s5.5 2 5.5 5M16 11.2a3 3 0 0 0 0-5.9M17.5 14.9c2 .6 3.4 2.3 3.4 4.6',
  gauge: 'M4.5 17a8 8 0 1 1 15 0M12 17l4-5',
  shield: 'M12 3.5 5.5 6v6c0 4 3 7 6.5 8.5 3.5-1.5 6.5-4.5 6.5-8.5V6L12 3.5Z',
  gear: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4ZM19.5 12a7.5 7.5 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7.4 7.4 0 0 0-2-1.2l-.3-2.5h-4l-.3 2.5c-.7.3-1.4.7-2 1.2l-2.3-1-2 3.4 2 1.5a7.5 7.5 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1c.6.5 1.3.9 2 1.2l.3 2.5h4l.3-2.5c.7-.3 1.4-.7 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2Z',
  logout: 'M15 8V5.5H5v13h10V16M10 12h10M17 9l3 3-3 3',
  chevron: 'M8 10.5 12 14.5l4-4',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6 6 18',
  collapse: 'M14 8l-4 4 4 4M4.5 4.5v15',
  /** Канцелярская кнопка: шляпка, ножка, игла. Ею закрепляют панель. */
  pin: 'M9.5 3.5h5M10 3.5v5l-3 3v1.5h10V11.5l-3-3v-5M12 13v7.5',
  expand: 'M10 8l4 4-4 4M19.5 4.5v15',
  /** Tabler Icons (MIT) — check */
  check: 'M5 12l5 5l10 -10',
  /** Tabler Icons (MIT) — arrow-right */
  'arrow-right': 'M5 12h14M13 6l6 6l-6 6',
  /** Tabler Icons (MIT) — search */
  search: ['M10 10m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0', 'M21 21l-6 -6'],
  plus: 'M12 5v14M5 12h14',
  upload: 'M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19h14',
  /**
   * Tabler Icons (MIT) — alert-triangle.
   * Три контура: треугольник, штрих, точка.
   */
  warning: [
    'M12 9v4',
    'M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0z',
    'M12 16h.01',
  ],
  /** Tabler Icons (MIT) — sparkles */
  spark: [
    'M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2z',
    'M16 6a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2z',
    'M9 18a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6z',
  ],
}

export type ShellIconName = keyof typeof PATHS | (string & {})

export function ShellIcon({ name, className = 'size-[18px]' }: { name: ShellIconName; className?: string }) {
  const raw = PATHS[name] ?? PATHS.apps!
  const paths = typeof raw === 'string' ? [raw] : raw

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      // Иконка здесь всегда рядом с подписью или у неё есть `aria-label`
      // на кнопке — читать её голосом отдельно нечего.
      aria-hidden="true"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
