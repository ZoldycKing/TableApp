# Дизайн-система Scatta

Единый источник правды для продукта. Эталон визуала: **лендинг Scatta** (`apps/web/src/components/marketing/scatta/`) и **кабинет проката** (`apps/web/src/components/builder/v2/prokat*`, `app-frame`, `layout-shell`). Токены CSS: `docs/brand/tokens.css` (подключается из `apps/web/src/app/globals.css`). Примитивы: `apps/web/src/components/ui/`. Живой макет всех состояний: **`/design-kit`** (dev/демо; в production — 404). Legacy `/design-lab` редиректит на `/design-kit`.

Документ на русском. Имена переменных — как в коде.

---

## 1. Токены

### 1.1. Цвета (светлая тема, `:root`)

| Переменная | Значение | Роль |
| --- | --- | --- |
| `--sc-bg-page` | `#F6F4EF` | Фон страницы |
| `--sc-bg-surface` | `#EEEBE4` | Утопленная поверхность / wash |
| `--sc-bg-elevated` | `#FFFFFF` | Карточки полей, панели, модалки |
| `--sc-bg-blue` | `#E7EEFA` | Холодный wash (маркетинг) |
| `--sc-bg-beige` | `#EFE8DC` | Тёплый wash |
| `--sc-bg-dark` | `#17181A` | Тёмный маркетинговый блок |
| `--sc-border-subtle` | `#ECECE8` | Hairline / делители |
| `--sc-border` | `#E3E3DF` | Базовая граница |
| `--sc-border-control` | `#A3A5AA` | Обводка контролов |
| `--sc-text` | `#141516` | Текст 1 (основной) |
| `--sc-text-2` | `#2B2D30` | Текст 2 |
| `--sc-text-3` | `#6E7076` | Текст 3 (подписи, мета) |
| `--sc-text-4` | `#A3A5AA` | Плейсхолдеры / disabled ink |
| `--sc-accent` | `#266DF0` | Акцент действий |
| `--sc-accent-hover` | `#1B4DB3` | Hover акцента |
| `--sc-accent-pressed` | `#1B4DB3` | Pressed акцента |
| `--sc-accent-soft` | `#E9F0FE` | Мягкий фон акцента |
| `--sc-accent-text` | `#266DF0` | Текст акцентного тона |
| `--sc-on-accent` | `#FFFFFF` | Текст на заливке акцента |
| `--sc-focus` | `#266DF0` | Цвет фокуса |
| `--sc-focus-ring` | `0 0 0 3px rgba(38,109,240,.28)` | Кольцо фокуса |
| `--sc-danger` / `-hover` / `-soft` / `-text` | `#C8402B` / `#A83422` / `#FBECEA` / `#C8402B` | Ошибка / destructive |
| `--sc-warning` / `-soft` / `-text` | `#A86A00` / `#F8EEDC` / `#A86A00` | Предупреждение |
| `--sc-success` / `-soft` / `-text` | `#16794A` / `#E3EEE6` / `#16794A` | Успех |
| `--sc-info` / `-soft` / `-text` | `#2F6DB5` / `#E6EFFA` / `#265C9C` | Информация |
| `--sc-st-new` / `-bg` / `-text` | `#7A8591` / `#EEF0F2` / `#4F5964` | Статус «Новая» |
| `--sc-st-progress` / `-bg` / `-text` | `#4E7CA8` / `#E8EFF6` / `#2F5D88` | «В работе» |
| `--sc-st-review` / `-bg` / `-text` | `#C18A2B` / `#FAF0DC` / `#7D5410` | «На проверке» |
| `--sc-st-done` / `-bg` / `-text` | `#2E9460` / `#E3F3EA` / `#1D6F43` | «Готово» |
| `--sc-st-overdue` / `-bg` / `-text` | `#C94A4A` / `#FBEAEA` / `#A93232` | «Просрочено» |
| `--sc-chart-1`…`-5` | `#266DF0`, `#4E7CA8`, `#C28A2E`, `#9A6B9E`, `#7A8590` | Серии графиков |
| `--sc-logo-sage` | `#3F6B5C` | Sage знака логотипа (не UI-акцент) |
| `--sc-logo-terracotta` / `--sc-logo-dot` | `#C4623A` | Terracotta-точка lockup |
| `--sc-ease` | `cubic-bezier(.16, 1, .3, 1)` | Базовая кривая движения |

Tailwind: `accent-*` = UI-синий (`--sc-accent*`). `sage-*` = только логотипная зелёная шкала. `clay-*` = terracotta.

Тёмная тема: те же имена в `[data-theme="dark"]` (см. `docs/brand/tokens.css`). В кабинете шаблонов встречается локальный `data-scheme='dark'` с переопределениями в module CSS — не смешивать с глобальным `[data-theme]`.

### 1.2. Бренд логотипа (один на весь продукт)

Источник правды — знак в шапке лендинга `/`: четыре скруглённых квадрата, нижний правый — `--sc-accent` (`#266DF0`). Компонент: `apps/web/src/components/marketing/logo.tsx` (`mark` = только знак, иначе знак + слово «Scatta»).

Старые sage/terracotta SVG в `public/brand/svg/` — архив; **не** подключать в продукт. Sage/terracotta **не** UI-акцент.

Запрет: не красить кнопки, чипы, прогресс-бары и фокус sage/terracotta. Акцент продукта — `#266DF0` / `accent-*`.

### 1.3. Радиусы

| Переменная | Значение | Применение |
| --- | --- | --- |
| `--sc-radius-sm` | `6px` | Мелкие метки |
| `--sc-radius-md` | `10px` | Инпуты, rect-кнопки, икон-кнопки |
| `--sc-radius-lg` | `14px` | Панели списков, карточки кабинета |
| `--sc-radius-xl` | `16px` | Модалки, крупные панели |
| `--sc-radius-full` | `9999px` | Пилюли, бейджи, FAB |
| `--radius-badge` | → full | Алиас приложения |
| `--radius-input` | → md | Алиас |
| `--radius-card` | → lg | Алиас |
| `--radius-panel` | `24px` | Крупные оболочки / fullscreen |

В эталоне проката крупный CTA часто **пилюля** с заливкой `--sc-text` (чёрная) — это роль kit `brand`, не `primary`. `primary` в kit — синий `#266DF0` для действий в формах/модалках. Синий также — акцент ссылок, бейджей, выбранных сегментов, FAB-подсказок.

### 1.4. Тени

| Переменная | Роль |
| --- | --- |
| `--sc-shadow-hairline` | Тонкая обводка-тень панелей |
| `--sc-shadow-float` | Парящие меню, модалки, flyout |
| `--shadow-app-sm/md/lg` | Лёгкие тени оболочки владельца |

По умолчанию кабинет опирается на hairline и цвет, а не на многослойные тени.

### 1.5. Отступы

| Переменная / паттерн | Значение |
| --- | --- |
| `--spacing-canvas-p` | `24px` |
| `--spacing-widget-p` | `16px` |
| `--spacing-element-g` | `12px` |
| Shell pad-x | `clamp(16px, 3cqw, 28px)` (`layout-shell`) |
| Shell pad-y / row | `16px` / `52px` |
| Телефон content inset | `16px` inline; низ `calc(96px + env(safe-area-inset-bottom))` под таббар+FAB |
| Маркетинг `--pad` / `--gut` | `40px` / `24px` (на ≤1099: `20px` / `12px`) |

### 1.6. Z-index (практика эталона)

| Слой | Типичный z | Где |
| --- | --- | --- |
| Сетка дня / sticky hours | 1–4 | `prokat.module.css` |
| Sticky nav / bottom chrome | 5 | `app-frame` |
| FAB | 6 | `app-frame` / prokat |
| Account / more panel | 6–8 | `app-frame` |
| Select/menu panel (kit) | 30 | `ui.module.css` `.panel` |
| Sheet / filter overlay | 40–81 | prokat / layout-shell |
| Modal scrim | 70 | `ui.module.css` `.scrim` |
| Skip-link / noise | 80–100 | маркетинг / platform |

Правило: панель поверх сетки закрывает протекание карточек **непрозрачным фоном + z-index**, без `overflow: hidden` на календаре.

### 1.7. Слои токенов

`docs/brand/tokens.css` делится на три слоя. Зависимость идёт только сверху вниз: слой не ссылается на тот, что выше.

| Слой | Имена | Что содержит | Где может использоваться |
| --- | --- | --- | --- |
| 1. Primitive | `--sc-p-*` | Сырые значения палитр: paper, ink, night, blue, red, amber, green, info, sage, terra, slate, steel, gold, emerald, rose, ochre, plum, gray | Только в `tokens.css`. Это единственное место с hex/rgb |
| 2. Semantic | `--sc-*` | Роли: текст, поверхность, граница, фокус, статусы, графики, логотип | Компоненты, модули, inline-стили. Значения — `var(--sc-p-…)` или слой бренда |
| 3. Brand | `--sc-brand`, `--sc-brand-night` и производные | Вход цвета клиента и его варианты | Только выбор цвета клиента (`appearance.ts`). Компоненты не читают напрямую |

Правила слоёв:

- Светлая тема — `:root`, тёмная — `[data-theme="dark"]`. Одни и те же имена semantic-слоя, разные значения.
- Brand-вход: `--sc-brand` (светлая схема) и `--sc-brand-night` (тёмная). В `tokens.css` на `:root` стоят значения Scatta по умолчанию (через primitive). Производные (`--sc-brand-hover`, `--sc-brand-soft`, `--sc-brand-text`, `--sc-on-brand` и night-пары) на корне бренда задаёт одна функция `builderV2BrandVars` из выбранного цвета, с проверкой AA. Она описана в §1.8. Роли `--sc-accent*` в CSS только ссылаются на эти значения.
- Роли акцента (`--sc-accent`, `-hover`, `-pressed`, `-soft`, `-text`, `--sc-on-accent`, `--sc-focus`, `--sc-focus-ring`) зависят от brand-входа. Они переобъявлены в `:root, [data-brand-scope]` и в `[data-brand-scope][data-scheme="dark"]`.
- Почему переобъявление, а не одна переменная на корне: custom property у потомка наследует уже вычисленное значение. Если `--sc-accent` задан только на `:root`, элемент внутри чужого бренда получит цвет корня. Поэтому каждый brand-scope повторяет роли.
- Статусы (`--sc-danger*`, `--sc-warning*`, `--sc-success*`, `--sc-info*`, `--sc-st-*`) и нейтральные роли brand-слоем не переопределяются. Их значения не зависят от цвета клиента.
- Шкалы тоже в CSS, а не только в таблицах этого документа: `--sc-space-1…7` (4–40px), `--sc-fs-*` и `--sc-fw-*` (типографика), `--sc-track-title`, `--sc-radius-*`, `--sc-z-*` (сетка 4 … skip 80), `--sc-dur-fast/base/slow` (150/250/450 мс), `--sc-ease`.

Проверка: `apps/web/src/lib/design-tokens.test.ts` резолвит semantic-имена через `var()` для светлой и тёмной темы и сравнивает их с зафиксированными значениями. Тот же тест запрещает hex/rgb/hsl вне primitive-слоя.

### 1.8. Контракт бренда клиента

Что клиент может менять:

- Один цвет из палитры кабинета (`BUILDER_V2_COLORS[accent][1]` в `appearance.ts`) — единственный вход бренда.
- Функция `builderV2BrandVars` выводит все роли: `--sc-brand-hover`, `--sc-brand-soft`, `--sc-brand-text`, `--sc-brand-focus`, `--sc-on-brand`, `--sc-brand-night*`, `--sc-on-brand-night`. Тёмные роли считаются **из того же** цвета, а не из отдельной пастельной пары: если заливка уже ≥ 3:1 к ночной странице и на ней есть AA-лейбл — цвет не трогаем; иначе поднимаем HSL-lightness бинарным поиском ровно до порога (оттенок сохраняется). Ссылка `--sc-brand-night-text` — минимальное осветление до 4.5:1.
- Значения ставятся только на корень `BuilderV2Theme` (`data-brand-scope` в `app-frame.tsx`): предпросмотр редактора, демо прокат и поддержки. Диалоги, которые порталятся внутрь, получают `data-brand-scope` сами. Остальные страницы (лендинг, вход и т.д.) этих переменных не получают и живут на токенах `:root`.

Гарантии (проверяются `brand-contract.test.ts`):

- Текст бренда (`--sc-brand-text` / `--sc-brand-night-text`) ≥ 4.5 на странице, surface и soft (бейдж и ссылка делят один токен). Светлая заливка кнопки (`--sc-brand`) не меняется; для Scatta заливка `#266DF0`, текст ссылок — отдельный более тёмный токен.
- Текст на кнопке (`--sc-on-brand`, `--sc-on-brand-night`) ≥ 4.5 на заливке. Тёмная заливка (`--sc-brand-night`) ≥ 3:1 к странице; разные бренды остаются различимыми (ΔE), а не схлопываются к одному бледному.
- Фокус (`--sc-brand-focus` / `--sc-brand-night-focus`) и полупрозрачное `--sc-focus-ring` ≥ 3:1 к фону страницы (amount в CSS совпадает с `LIGHT/DARK_FOCUS_RING_AMOUNT` в `appearance.ts`).
- Soft ≥ 1.2 к странице, чтобы бейдж был виден.
- Проверяются все 17 вариантов палитры и 5 образцов `/design-kit` × 2 темы.

Чего клиент не может менять:

- Статусы: `--sc-danger*`, `--sc-warning*`, `--sc-success*`, `--sc-info*`, `--sc-st-*`. Они не читают бренд.
- Нейтральные поверхности, текст и границы (`--sc-bg-*`, `--sc-text*`, `--sc-border*`).
- Типографика, отступы, радиусы, z-index, motion, раскладка и логотип продукта (§1.2).

Переходный период:

- Если клиент не выбрал цвет, брендовых переменных нет и работают токены Scatta на `:root`. Дефолт бренда — акцент Scatta, не sage.
- `--v2-brand` остаётся алиасом светлого входа только на переходный период и помечен `@deprecated` в `builderV2ThemeStyle`. Новый код его не читает. `--v2-brand-light` удалён.

Дефолт для новых приложений и шаблонов:

- `theme.accent` по умолчанию — `scatta` (токены продукта, без клиентского override). Значение `blue` в палитре — отдельный цвет `#315f91`, его не путать с Scatta.
- Новые экземпляры из шаблонов и пустые приложения создаются с `scatta`. Уже сохранённые приложения с явным `green`/`blue`/другим цветом не мигрируются.

Известные ограничения:

- В остальных модулях кабинета (`booking`, `prokat`, `service`, `support`, `view`, `projects`, `dispatch`, `layout-shell`) ещё стоят литеральные `#3F6B5C`-тона. Они не зависят от бренда клиента. Перевод на `--sc-accent` — отдельными PR по модулям вместе с переносом шаблонов.
- `pnpm lint:js` и `pnpm lint:css` падают на `main` и не входят в CI; долг записан в `docs/design-audit-2026-12.md`.

---

## 2. Типографика

### 2.1. Шрифты

| Переменная | Семейство | Роль |
| --- | --- | --- |
| `--font-scatta-sans` / `--sc-font` | IBM Plex Sans | UI и маркетинг |
| `--font-scatta-mono` / `--sc-font-mono` | IBM Plex Mono | Время, даты в таблицах, числа, ID |
| `--font-piazzolla` | Piazzolla Italic | Акцентное слово (маркетинг `.accent-word`) |
| `--font-onest` | Onest | Legacy-мост кабинета; не расширять |

Подключение: `apps/web/src/app/fonts.ts`, `layout.tsx`.

Не использовать Inter / Roboto / Arial как продуктовый стек на новых экранах.

### 2.2. Шкала (кабинет / kit)

| Роль | Размер / вес / интерлиньяж |
| --- | --- |
| Заголовок экрана | ~28–32px / 500–600 / 1.15, tracking −0.02…−0.04em |
| Заголовок модалки | 18px / 500 |
| Кнопка md | 14.5px / 500 / 1 |
| Кнопка sm | 14px / 500 |
| Поле | 15px (на телефоне platform — 16px) |
| Подпись / hint | 13–13.5px, цвет `--sc-text-3` |
| Бейдж | 12.5px |
| Mono table head | 11.5px / 400 |
| Mono time / money | 11–13px, `font-variant-numeric: tabular-nums` |

Маркетинговый display крупнее и задаётся в `scatta/landing.css` / `elaya/inner-pages` — не смешивать шкалы лендинга и кабинета в одном экране.

### 2.3. Правила форматов

| Тип | Правило | Код |
| --- | --- | --- |
| Дата | `дд.мм.гггг` (пример `24.11.2026`); хранение ISO `YYYY-MM-DD` | `formatRuDate` в `ui/format.ts` |
| Время | `чч:мм` 24ч | `formatRuTime` |
| Числа | `ru-RU`, tabular nums в mono | |
| Валюта | `Intl… currency: 'RUB', maximumFractionDigits: 0` → `6 150 ₽`; ноль — `0 ₽` или `—` по контексту | `formatMoney` / `formatMoneyOrZero` в `lib/money.ts` (реэкспорт из `prokat-logic` / `service-logic`) |
| Плюралы | `1 запись / 2 записи / 5 записей` | `ruPlural` / `ruCount` в `ui/format.ts` |

Несогласованность: витрина магазина показывает копейки (`1 290,00 ₽`) — привести к правилу без дробной части на этапе 2.

---

## 3. Сетка и раскладка

### 3.1. Контрольные ширины

`390` · `768` · `1280` · `1440` · `1920`

### 3.2. Брейкпоинты продукта

| Условие | Поведение |
| --- | --- |
| ≥1024 (`@container builder-app` / media) | Сайдбар кабинета, двухколоночные доски |
| 760–1023 | Планшет: уплотнение, без полного phone-chrome |
| <760 (часто `@container` max 759) | Телефон: шапка `.top`, нижний таббар, FAB, `padding-bottom` контента ~96px + safe-area |
| Маркетинг ≤1099 | Мобильная сетка лендинга |

### 3.3. Оболочки

| Оболочка | Путь | Заметки |
| --- | --- | --- |
| App frame | `builder/v2/app-frame.tsx` + `app-frame.module.css` | `.top`, `.body`, `.nav`, FAB, account/more |
| List / detail shell | `builder/v2/layout-shell.tsx` + `layout-shell.module.css` | Список+карточка, фильтры |
| Platform shell | `shell/platform-shell.tsx` | Кабинет владельца пространства |
| Marketing | `marketing/scatta/landing.tsx` + `landing.css` | Эталон лендинга |

---

## 4. Компоненты

Состояния, которые нужно покрывать: **default / hover / focus / active / disabled / loading / empty / error** (где применимо).

### 4.1. Кнопки

| | |
| --- | --- |
| **Kit** | `apps/web/src/components/ui/button.tsx` + `ui.module.css` |
| Роли | `primary` · `secondary` · `ghost` · `danger` · `brand` |
| Размеры | `md` min-height 42 · `sm` 36 — **один радиус и высота на размер** |
| Радиус | `--sc-radius-md` (10) для всех ролей, кроме `brand` |
| Focus | outline 2px accent, offset 2 |
| Текст | **не переносится** (`white-space: nowrap`); длинная подпись — короче copy или другой паттерн, не wrap |
| Disabled | один стиль: opacity 0.45, `cursor: not-allowed` |
| Loading | `loading` → `aria-busy`, disabled + спиннер `::after`; один вид на все роли |
| Витрина | `/design-kit` — сетка роль × (default / disabled / loading) |

Иерархия:

| Роль | Вид | Когда |
| --- | --- | --- |
| `primary` | синяя заливка `--sc-accent` | основное действие в формах и модалках |
| `secondary` | обводка | отмена / вторичное |
| `ghost` | текст без заливки | тихие действия в шапке и списках |
| `danger` | красная заливка `--sc-danger` | удаление / разрушающее |
| `brand` | чёрная **пилюля** (`--sc-radius-full`) | только CTA лендинга («Попробовать») и крупные CTA кабинета по макету; не смешивать с `primary` в одной панели |

**Дубли (миграции в PR экранов):** `.platform-primary/secondary` в `app/platform.css`; `owner-ui.tsx`; локальные кнопки в `prokat.module.css`, `prototype.module.css`, шаблонах.

### 4.2. Инпуты

| | |
| --- | --- |
| **Kit** | `ui/field.tsx` → `TextField`, `FieldLabel` |
| Размер | **одна высота с селектом/датой/временем:** min-height 42, radius 10, font 15, border `--sc-border` |
| Focus | outline 2px `--sc-accent`, offset 2 — **та же толщина**, что у `control`/кнопок; без браузерного чёрного кольца |
| Error | `aria-invalid` → border `--sc-danger` |
| Disabled | фон `--sc-bg-surface` |
| `labelHidden` | скрыть видимую подпись (для составных контролов вроде DurationField) |
| **Дубли** | `.platform-input`; нативные `<input>` в настройках билдера |

Пикеры (`DateField` / `TimeField` / `DateRangeField`): иконка календаря или caret **внутри** поля (не снаружи). `DurationField` — одна внешняя подпись; число и единица без вторых лейблов.

### 4.3. Селекты (без нативных)

| | |
| --- | --- |
| **Kit** | `ui/select.tsx` (кастомный список, не `<select>`) |
| Хром | тот же min-height 42 / font 15 / radius 10, что у `TextField` |
| Панель | z-index 30, shadow float, option hover = accent-soft |
| **Дубли / пробел** | В билдере и platform часто нативный `<select>` — не по гайду |

### 4.4. Чекбоксы / радио / тумблеры

| | |
| --- | --- |
| Checkbox | `ui/choice.tsx` → `Checkbox` — кастомный `role="checkbox"`, **не** native `<input type="checkbox">` |
| Checked | box заливка `--sc-accent` + белая галочка |
| Focus | outline 2px accent (на `/design-kit` есть демо `demoFocus`) |
| Disabled | opacity 0.45 |
| Switch | `ui/choice.tsx` → `Switch` (track 36×22) |
| Radio / RadioGroup | `ui/choice.tsx` → `Radio`, `RadioGroup` (кастомные, без native radio). Старые нативные radio в диалогах — мигрировать в PR экранов |

### 4.5. Чипы

| | |
| --- | --- |
| Kit | `ui/chip.tsx` → `Chip` (`aria-pressed`, tones, disabled) |
| Практика шаблонов | `ListFilterChips`; `.dayChips` / локальные chips — свести в PR экранов |
| Витрина | `/design-kit` |

### 4.6. Табы и сегменты

| | |
| --- | --- |
| Tabs (underline) | `ui/tabs.tsx` |
| Segmented | `ui/segmented.tsx` → `Segmented`; выбранный сегмент — accent soft + обводка `--sc-accent` (не sage); `fullWidth` для форм; на узких — меньше padding/font, **не** `white-space: normal` |
| Локальные | `.daySeg` (prokat), projects `Segmented` — заменить в PR экранов |

**Текст в сегментах и кнопках никогда не переносится** (`white-space: nowrap`). Если подпись не влезает в одну строку до 360 px — ужать padding/шрифт в kit или сменить раскладку (карточки друг под другом), но не ломать строку.

### 4.7. Таблицы и списки

| | |
| --- | --- |
| DataTable | `ui/data-table.tsx` |
| List shell | `layout-shell.tsx` (`ListScreenShell`, search, filter toolbar) |
| Client table | `prokat-clients.tsx` + CSS |
| Spreadsheet | `components/grid/spreadsheet-grid.tsx` |
| Hover row | фон `#F7F9FE` в kit |

**Адаптив DataTable:**

- ≥641px — таблица; если колонки не влезают, горизонтальный скролл с видимым краем (градиент-fade).
- ≤640px — список карточек (лейбл → значение); колонки вроде «Сумма» не обрезаются.

### 4.7a. MetricStrip (KPI-ряд)

| | |
| --- | --- |
| Kit | `ui/metric-strip.tsx` — равные колонки, без карточек |
| Эталон | `/app` обзор, «Сегодня» проката (`prokat-today`) |
| Showcase | `/design-kit` → MetricStrip |

Правила:

- Верхняя линия и вертикальные разделители — один токен видимости: `--sc-border` (как горизонтали блоков `.next` / `.foot`), не `--sc-border-subtle` и не «толстая» `--sc-text`.
- Паддинг ячейки: **16px** по вертикали; у 2-й/3-й — **20–24px** слева; справа перед линией — тот же inset (в kit `22px`, на ≤389: `14px`).
- Подпись `small` + число `b` (tabular); `bad` красит число в `--sc-danger`. Ссылки — через `href` у пункта, не обёртка-карточка.
- Не заменять этот ряд на KPI-карточки с бордером/фоном ради декора.

### 4.8. Карточки

Карточка **не** базовый декоративный контейнер. Разрешена как контейнер взаимодействия (строка списка, товар, KPI действия).

| | |
| --- | --- |
| Detail card | `DetailCardShell` / `DetailSection` в `layout-shell.tsx` |
| Template cards | локальный CSS шаблонов |
| Runtime | `views/card.tsx` |
| **Kit Card** | отсутствует намеренно |

### 4.9. Бейджи статусов

| | |
| --- | --- |
| Kit | `ui/badge.tsx` — tones `neutral` / `info` / `wait` / `ok` / `bad` |
| Platform | `.platform-status` |
| Runtime | `StatusPill` в `runtime/ui.tsx` |
| Шаблоны | локальные `Badge` в support/projects/dispatch/prokat |
| **Дубли** | много; целевой — kit `Badge` + токены `--sc-st-*` |

### 4.10. Модалки (центрированные)

| | |
| --- | --- |
| Kit | `ui/modal.tsx` — scrim z=70, radius 16, max-width 32rem |
| Focus trap / Esc | через `useDismiss` |
| **Дубли** | `builder/prototype/dialog.tsx`; `publish-dialog`, `access-dialog`, `calendar-create-dialog`, `section-dialog`, table-*-dialog |

### 4.11. Поповеры / меню

| | |
| --- | --- |
| Menu | `shell/menu.tsx` |
| User / workspace | `shell/user-menu.tsx`, `workspace-switcher.tsx` |
| Account / more | `app-frame` |
| Filter menu | `layout-shell` |
| **В `ui/` barrel** | нет |

### 4.12. Тосты

| | |
| --- | --- |
| Kit | `ui/toast.tsx` → `ToastProvider` / `useToast` / `ToastDemoButton` |
| Mock лендинга | `.toast` в `scatta/landing.css` — не использовать в продукте |

### 4.13. Пустые состояния

| | |
| --- | --- |
| **Kit** | `ui/empty-state.tsx` → `EmptyState` — title + optional hint + optional action; **без** декоративной карточки |
| Runtime | `EmptyState` в `runtime/ui.tsx` (Tailwind) — мигрировать на kit в PR экранов |
| Platform | не плодить локальные dashed-card empty; брать kit |

Правило: одно предложение + одно действие (§6). Не оборачивать EmptyState в border/shadow «ради пустоты».

### 4.14. Скелетоны

| | |
| --- | --- |
| Kit | `ui/skeleton.tsx` → `Skeleton` (`rect` / `circle` / `pill`) |
| Локально | `.scheduleSkeleton` в booking — свести позже |

### 4.15. Аватары

| | |
| --- | --- |
| Kit | `ui/avatar.tsx` — 6 геометрических вариантов, без букв |
| Дубли | `runtime/ui.tsx` Avatar; `booking-avatar.tsx`; CSS `.av` на лендинге |

### 4.15b. Тултип

| | |
| --- | --- |
| Kit | `ui/tooltip.tsx` → `Tooltip` (hover/focus, placement top/bottom) |

### 4.16. Датапикер

| | |
| --- | --- |
| Kit | `ui/pickers.tsx` — `DateField`, `DateRangeField`, `TimeField`, `InlineRangeCalendar` |
| Duration | `ui/duration-field.tsx` |
| Календари домена | `booking-calendar.tsx`, `prokat-day-board.tsx`, `team-calendar.tsx` |

### 4.17. Таймлайн

| | |
| --- | --- |
| День проката | `prokat-day-board.tsx` + `prokat.module.css` |
| Gantt проектов | `projects-gantt.tsx` |
| **В kit** | нет; эталон — day board проката (часы, визиты, легенда, detail drawer) |

---

## 5. Паттерны страниц

| Паттерн | Эталон | Ключевые элементы |
| --- | --- | --- |
| Список + карточка | Клиенты / брони проката | `ListScreenShell` + detail drawer/panel |
| Таблица с фильтрами | Тикеты support / клиенты | поиск, чипы, sort, mono-даты |
| Форма в модалке | Новая бронь / kit Modal | центрированная, head/body/foot |
| Дашборд «Сегодня» | `prokat-today.tsx` | KPI-ряд hairline, срочный блок, список выдачи, без декоративных карточек-статов ради декора |
| Обзор пространства | `/app` → `business-overview.tsx` | тот же язык: top + next CTA `brand` + hairline metrics + плоские ряды; оболочка `AppChrome`/`PlatformShell` |
| Платформенный `/my` | `my-home.tsx` | владелец/сотрудник отдельно от «Где вы клиент» (ссылки-only, без данных бизнеса) |
| Настройки | `prokat` settings | секции `DetailSection`, формы |
| Публичная клиентская | `/a/[slug]`, cabinet view | таббар телефона, каталог/статус заказа |
| Авторизация | `/login` | одна колонка, код на почту; UI-акцент синий, без sage-бордеров выбора |

---

## 6. Тон текстов

- Коротко и по делу: что сделать сейчас, без маркетингового тумана в кабинете.
- Глаголы действия на кнопках: «Выдать», «Принять», «Новая бронь».
- Ошибки — что случилось и что сделать; не «Что-то пошло не так» без следующего шага.
- Пустые состояния — одно предложение + одно действие.
- Не хардкодить в гайде число шаблонов: формулировки про «готовое приложение» / «ваш процесс».

---

## 7. Проверки в CI и локально

Заслон против регрессий дизайна (без переписывания старых экранов):

| Команда | Что делает |
| --- | --- |
| `pnpm design-guard:ci` | Проверяет **добавленные строки** vs `origin/main...HEAD` (новые файлы — целиком). Падает на сырых цветах, native `<select>` / date-input, `window.confirm`/`alert`. Шаг **Design guards** в `.github/workflows/ci.yml`. |
| `pnpm design-guard:full` | Полный отчёт по `apps/web`: число нарушений по правилам + топ файлов (exit 0). |
| `pnpm lint:js` | ESLint flat (`eslint.config.mjs`) — запрет native select/date и `window.confirm`/`alert` в JSX. **Не в CI и сейчас падает**: конфиг не парсит TSX (нет TS-парсера). Пока проверку несёт `design-guard`. |
| `pnpm lint:css` | Stylelint (`stylelint.config.mjs`) — `color-no-hex` и запрет `rgb`/`hsl` вне allowlist. **Не в CI и сейчас падает**: общие стилевые правила дают ~4.5k старых замечаний. Пока проверку несёт `design-guard`. |

Сырые `#hex` / `rgb()` / `hsl()` разрешены только в источниках токенов: `docs/brand/tokens.css`, `apps/web/src/app/globals.css`. В продуктовом коде — только `var(--sc-*)` (и алиасы kit). Нативные `<select>`, `<input type="date|time|datetime-local">`, `window.confirm` / `window.alert` — запрещены; брать kit (`Select`, `DateField`/`TimeField`, Modal/toast).

Старый долг (~тысячи попаданий) **не** валит CI: gate смотрит только строки, добавленные относительно `main`, даже если файл уже был в PR. Поэтому правка в общем файле (например, `ui.module.css`) не требует переписывать его старые строки; но новый hex в любой строке падает. Полный срез — в `docs/design-audit-2026-12.md` (обновлять числа после крупных волн миграции).

## 8. Чек-лист приёмки нового экрана / PR

1. Только токены `--sc-*` (или алиасы из kit); sage/terracotta не в UI; **нет** новых hex/rgb/hsl вне файлов токенов.
2. Шрифт Plex Sans / Mono; даты `дд.мм.гггг`; деньги без копеек (`ru-RU` RUB, 0 fraction).
3. Крупный CTA кабинета по макету — `brand` (чёрная пилюля); действия в формах/модалках — `primary` (синий).
4. Селекты и дата/время — kit, не нативные; без `window.confirm`/`alert`.
5. На телефоне (<760): шапка, таббар, FAB clearance, контент не обрезан `overflow: hidden` предком без скролла.
6. Проверка на 390 и 1440; нет наложений интерактива; фокус видим.
7. Состояния: empty / loading / error покрыты.
8. Компонент взят из `ui/` или shell; новый дубль не плодить.
9. Модалки центрированные; панели поверх сетки — opaque + z-index.
10. Скрин в PR + соответствие этому документу.
11. Локально: `pnpm design-guard:ci` зелёный на вашем diff (то же, что CI).

---

## 9. Карта компонентов → код

| Компонент | Путь | Статус |
| --- | --- | --- |
| Button | `components/ui/button.tsx` | есть; дубли platform/owner/local |
| TextField / FieldLabel | `components/ui/field.tsx` | есть |
| Select | `components/ui/select.tsx` | есть |
| Checkbox / Switch | `components/ui/choice.tsx` | есть |
| Radio / RadioGroup | `components/ui/choice.tsx` | есть |
| Tabs | `components/ui/tabs.tsx` | есть |
| Segmented | `components/ui/segmented.tsx` | есть |
| Chip | `components/ui/chip.tsx` | есть |
| DataTable | `components/ui/data-table.tsx` | есть |
| Badge | `components/ui/badge.tsx` | есть; дубли StatusPill / local Badge → PR экранов |
| Modal | `components/ui/modal.tsx` | есть; дубли dialogs → PR экранов |
| Menu / Popover | `components/shell/menu.tsx` | есть вне `ui/` |
| Toast | `components/ui/toast.tsx` | есть |
| Tooltip | `components/ui/tooltip.tsx` | есть |
| EmptyState | `components/ui/empty-state.tsx` (+ runtime до миграции) | есть |
| MetricStrip | `components/ui/metric-strip.tsx` | есть; hairline KPI `/app` + «Сегодня» |
| Skeleton | `components/ui/skeleton.tsx` | есть |
| Avatar | `components/ui/avatar.tsx` | есть; дубли |
| Date/Time pickers | `components/ui/pickers.tsx` | есть |
| DurationField | `components/ui/duration-field.tsx` | есть |
| Timeline (day) | `components/builder/v2/prokat-day-board.tsx` | эталон шаблона |
| App frame | `components/builder/v2/app-frame.tsx` | эталон chrome |
| Layout shell | `components/builder/v2/layout-shell.tsx` | списки |
| Logo | `components/marketing/logo.tsx` | sage/terracotta только здесь |
| Format helpers | `components/ui/format.ts` | даты/плюралы |
| Money | `lib/money.ts` | SoT валюты |
| Tokens | `docs/brand/tokens.css` | SoT |
| Showcase | `app/design-kit/` | **`/design-kit`** |

---

## 10. Связанные артефакты

- Свотчи и PNG: `docs/brand/`
- Аудит расхождений: `docs/design-audit-2026-12.md`
- Скрины аудита: `artifacts/design-audit/`
