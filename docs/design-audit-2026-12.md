# Аудит дизайна Scatta — 2026-12

Этап 1: только документация и инвентаризация. Эталон: лендинг Scatta + кабинет проката (`docs/design-system.md`).  
Скрины: `artifacts/design-audit/<id>-390.png` и `<id>-1440.png` (демо-сессия `ses_shopvisual_owner` / workspace `wsp_fy132o16ypnkwpnu` там, где нужен вход). Копии также в `/opt/cursor/artifacts/design-audit/`.

Статусы:

- **по макету** — совпадает с эталоном (токены, CTA, типографика, chrome)
- **частично** — токены/шрифт Scatta есть, но паттерн, CTA, плотность или компоненты выбиваются
- **старый стиль** — заметно другой язык (карточки-декор, другая иерархия кнопок, legacy-паттерны platform/витрины)

---

## Сводка

| Статус | Строк в таблице |
| --- | ---: |
| По макету | 11 |
| Частично | 27 |
| Старый стиль | 8 |
| Служебные / не снято / редирект на логин | 9 |
| **Всего строк** | **55** |

Строки «Модалки» и «Empty states» — сводные, не отдельные экраны; «Empty states» указан как сквозная тема.

Снято **102** кадра (390+1440) + доп. auth-скрины help/security. Ни один целевой экран не подменён пустым логином при наличии сессии.

---

## Таблица маршрутов

| Маршрут / экран | Статус | Что выбивается | Скрины |
| --- | --- | --- | --- |
| `/` лендинг | по макету | Эталон маркетинга (чёрные пилюли CTA, Plex, accent blue) | `landing-*` |
| `/prokat-shot?view=dashboard` Сегодня | по макету | Эталон кабинета | `prokat-today-*` |
| `/prokat-shot?view=timeline` | по макету | Day board / легенда / FAB | `prokat-timeline-*` |
| `/prokat-shot?view=clients` | по макету | Список+карточка | `prokat-clients-*` |
| `/prokat-shot?view=settings` | по макету | Секции настроек | `prokat-settings-*` |
| `/prokat-shot?view=cabinet` | по макету | Клиентская страница проката | `prokat-cabinet-*` |
| `/prokat-shot?view=booking` | по макету | Форма брони | `prokat-booking-*` |
| `/design-lab` | по макету | Витрина kit | `design-lab-*` |
| `/not-found` (любой 404) | частично | Общий Scatta chrome ок; sage в крупном «404»; карточки-навигация | `not-found-*` |
| `/login` | по макету | Kit: Segmented (accent blue), TextField, Button; логотип lockup с terracotta-точкой; состояния empty/error/loading/code | `login-*` + `artifacts/login-kit/` |
| `/features` | частично | Маркетинг-шелл с **синими** CTA и плавающей шапкой — отличается от чёрных пилюль `/` | `features-*` |
| `/how-it-works` | частично | То же расхождение CTA/nav с эталоном `/` | `how-it-works-*` |
| `/solutions` | частично | Внутренние маркетинговые страницы Elaya/Scatta mix | `solutions-*` |
| `/solutions/client-portal` | частично | То же | `solutions-client-portal-*` |
| `/templates` | частично | Синие CTA, карточки шаблонов | `templates-*` |
| `/templates/zakazy` | частично | Маркетинг ок по токенам; превью магазина — витринные карточки | `templates-zakazy-*` |
| `/templates/salon` | частично | Booking-demo в превью ≠ плотность проката | `templates-salon-*` |
| `/templates/zayavki` | частично | Dispatch-превью | `templates-zayavki-*` |
| `/templates/proekty` | частично | Projects-превью | `templates-proekty-*` |
| `/templates/podderzhka` | частично | Support-превью | `templates-podderzhka-*` |
| `/pricing` | частично | Маркетинг-шелл ≠ CTA лендинга | `pricing-*` |
| `/legal/terms` `/privacy` `/offer` | частично | Текстовые страницы на токенах; шапка как у внутренних | `legal-*` |
| `/demo` | частично | Редирект/алиас каталога шаблонов | `demo-*` |
| `/support-shot` | частично | Каркас кабинета близок; primary **синяя rect**, не чёрная пилюля; локальные Badge/chips | `support-shot-*` |
| `/service-shot` | частично | Тот же класс отклонений, что support | `service-shot-*` |
| `/projects-shot` | частично | Доска/Гант; сегменты локальные; CTA синие | `projects-shot-*` |
| `/dispatch-shot` | частично | KPI-карточки сверху; чипы приоритета; badges | `dispatch-shot-*` |
| `/dispatch-shot/act-preview` | частично | PDF-акт шаблона «Заявки и выезды» (zayavki); отдельный документный стиль | `dispatch-act-*` |
| `/apps/[id]/preview` (магазин) | частично | Таббар ок; сетка товарных карточек; цены с копейками | `apps-preview-*` |
| `/apps/[id]` редактор | частично | Canvas/chrome конструктора + runtime магазина | `apps-editor-*` |
| `/a/prodazhi` публичное | частично | Клиентская витрина; sage в app-mark; копейки | `published-*` |
| `/apps/[id]/conversations` | частично | Оболочка сообщений приложения | `apps-conversations-*` |
| `/help` (с сессией) | по макету | Kit: PageHeader, TextField, Modal/Toast в OwnerHelp; Flat list статей | `help-auth-*` + `artifacts/security-help-kit/` |
| `/security` (с сессией) | по макету | Kit: PageHeader, panelList, Badge, EmptyState, Toast; даты `formatRuDate` | `security-auth-*` + `artifacts/security-help-kit/` |
| `/app` обзор пространства | по макету | Kit: hairline metrics, brand CTA, плоские ряды, EmptyState; chrome `AppChrome` | `app-home-*` + `artifacts/app-my-kit/` |
| `/apps` список приложений | по макету | Kit: плоские ряды, Badge, EmptyState, Modal; CTA brand/secondary | `apps-list-*` + `artifacts/apps-kit/` |
| `/apps/new` | по макету | Kit: Segmented режим, TextField/Radio/Checkbox, EmptyState | `apps-new-*` + `artifacts/apps-kit/` |
| `/tables` | по макету | Kit: плоские ряды, даты DD.MM.YYYY, PageHeader | `tables-*` + `artifacts/tables-team-kit/` |
| `/messages` | по макету | Kit EmptyState + Chip; плотный inbox; доступ через Checkbox | `messages-*` + `artifacts/messages-usage-kit/` |
| `/team` | по макету | Kit: участники/роли без platform-форм | `team-*` + `artifacts/tables-team-kit/` |
| `/usage` | по макету | Лимиты без progress-декора; tabular-nums; даты DD.MM.YYYY | `usage-*` + `artifacts/messages-usage-kit/` |
| `/import` | по макету | Kit: мастер импорта (#67) + каталоги A–D (#73/#77/#79) | `import-*` + `artifacts/import-catalog-*` |
| `/setup` | по макету | Kit: единая wide-колонка, футер/Опубликовать, степпер, review без native select, рабочий предпросмотр | `setup-*` + `artifacts/setup-kit/` |
| `/my` (владелец) | по макету | Владелец/сотрудник отдельно от «Где вы клиент» (ссылки-only); kit EmptyState; без KPI-карточек | `my-*` + `artifacts/app-my-kit/` |
| `/help` без сессии | служебный | Показ `/login` (кроме `?article=import` — маркетинговый гайд) | `help-*` |
| `/security` без сессии | служебный | Показ `/login` | `security-public-*` |
| `/apps/[id]/automations` | частично | Складская автоматизация (`StockAutomationPanel`), не 404 | `apps-automations-*` |
| `/motion-lab` | служебный | Dev/marketing lab | `error-sim-*` |
| `error.tsx` / `global-error.tsx` | служебный | Компоненты есть; live-экран ошибки рантайма не провоцировали | — |
| `/builder-lab` | служебный | Dev-only прототип; не эталон кабинета | (не в основной пачке; доступен локально) |
| `/pay/[id]` | по макету | Kit: PageHeader, Badge, Button; даты DD.MM.YYYY; states waiting/loading/error/success; `?demo=` вне prod | `pay-kit-*` + `artifacts/pay-kit/` |
| `/tables/[tableId]`, `/t/[tableId]` | по макету | Kit: Segmented режим, Modal/фильтры/ячейки без native select/date, даты DD.MM.YYYY, один primary | `table-sheet-*` + `artifacts/table-sheet-kit/` |
| `/import/[runId]` | не снят | Нужен активный run | — |
| Empty states | по макету | Kit `EmptyState` на `/app`, `/my`, `/messages` | kit |
| Модалки (открытые) | частично | Kit Modal vs dialogs билдера — дубли; отдельный раунд скринов на этапе 2 | — |

---

## Дубли и пробелы kit

### Уже в `components/ui/` (фундамент #57)

Radio / RadioGroup · Chip · Segmented · Toast · Skeleton · Tooltip — см. `/design-kit` и `docs/design-system.md`.

### По-прежнему нет как отдельного примитива

Card-примитив (намеренно — карточки не декор) · Timeline-примитив (эталон дня — `prokat-day-board`)

### Дубли (одна роль — несколько реализаций)

| Роль | Где |
| --- | --- |
| Button | `ui/Button`, `.platform-primary/secondary`, `owner-ui`, local CSS шаблонов/prototype |
| Modal/Dialog | `ui/Modal`, `PrototypeDialog`, `*-dialog.tsx` |
| Badge / status | `ui/Badge`, `StatusPill`, `.platform-status`, local Badge |
| Avatar | `ui/Avatar`, runtime, booking-avatar, landing `.av` |
| Select/Field | kit vs native `<select>`/`<input>` vs platform-input |
| Tabs/Segments | `ui/Tabs` vs daySeg / Segmented / chips |
| formatMoney | `prokat-logic.ts` и `service-logic.ts` |
| Empty | runtime `EmptyState` vs ad-hoc platform cards |

### Техдолг токенов и guard

Срез `pnpm design-guard:full` (2026-12, после #59; allowlist: `docs/brand/tokens.css`, `apps/web/src/app/globals.css`):

| Правило | Нарушений |
| --- | ---: |
| `no-raw-color` (hex/rgb/hsl вне токенов) | 2892 |
| `no-native-select` | 213 |
| `no-native-date-input` | 8 |
| `no-window-dialog` (`confirm`/`alert`) | 6 |
| **Всего** | **3119** |

Топ файлов по сырым цветам/запретам: `prokat.module.css`, `support.module.css`, `view.module.css`, `service.module.css`, `landing.css` — долг эталонов и шаблонов, не валит CI (gate только на diff к `main`, см. `docs/design-system.md` §7).

Долг линтеров (не в CI, падают на `main`):

- `pnpm lint:js` — ESLint flat config не парсит TSX (нет TS-парсера). Пока JS/JSX-запреты несёт `design-guard`.
- `pnpm lint:css` — Stylelint даёт ~4.5k старых замечаний по общим правилам; color-правила тоже перекрывает `design-guard` на diff.
- Литералы `#3F6B5C` в модулях кабинета (~200) — отдельными PR по модулям вместе с переносом шаблонов, не в PR бренда.

Прочее:

- Tailwind `--color-sage-*` мапится на accent — путаница с логотипным sage.
- `--sc-logo-dot` должен совпадать с terracotta в SVG (`#C4623A`); сверять с `docs/brand/tokens.css`.

---

## Показательные скрины «старый стиль» (базовый снимок аудита)

Исторические кадры до миграции: `usage-*`, `messages-*`, `tables-*`, `apps-list-*`, `import-*`, `security-auth-*`, `help-auth-*`.

Актуальные kit-кадры: `artifacts/app-my-kit/`, `artifacts/apps-kit/`, `artifacts/tables-team-kit/`, `artifacts/messages-usage-kit/`, `artifacts/security-help-kit/`. Дополнительно «частично, но близко к старому витринному»: `published-390.png`, `apps-preview-390.png` (копейки, product cards).

---

## План этапа 2 (PR по 1–2 экрана)

Порядок по важности для единого стиля:

| PR | Экраны | Фокус |
| --- | ---: | --- |
| 2.0 | Фундамент kit | Токены sage≠accent, `lib/money`, Radio/Chip/Segmented/Toast/Skeleton/Tooltip, `/design-kit` — **сделано (#57)** |
| 2.1 | `/login` | Убрать sage с UI-сегментов; выровнять поля/кнопки под kit — **сделано (#58)** |
| 2.2 | `/app` обзор + `/my` | Убрать декоративные KPI-карточки; язык как «Сегодня» проката; развести клиентский `/my` — **сделано (#59)** |
| 2.2a | CI design guard | eslint/stylelint + `design-guard` diff-only + полный отчёт; без переноса экранов — **этот PR** |
| 2.3 | `/apps` + `/apps/new` | Список/создание без platform-card шума; CTA как в эталоне — **сделано (этот PR)** |
| 2.4 | `/tables` + `/import` | Список таблиц и импорт — **сделано (#67 + каталоги)** |
| 2.5 | `/messages` + empty kit | Единый EmptyState; плотный список диалогов — **сделано (#81)** |
| 2.6 | `/team` + `/usage` | `/team` (#80); `/usage` (#81) |
| 2.7 | `/security` + `/help` | Привести chrome к platform→Scatta cabinet — **этот PR** |
| 2.8 | Маркетинг inner (`/features`, `/how-it-works`, `/pricing`, `/templates*`) | Выровнять CTA/nav с эталоном `/` |
| 2.9 | Support cabinet (`/support-shot` → runtime) | Primary пилюли, Badge→kit, сегменты |
| 2.10 | Dispatch cabinet | KPI без карточек-декора; chips→общий Chip |
| 2.11 | Projects + Service | Сегменты/доска под токены; CTA |
| 2.12 | Shop storefront (`/a/*`, preview) | Цены без копеек; карточки товара по правилам; badge kit |
| 2.13 | Booking (salon) | Calendar chrome к day-board грамматике где уместно |
| 2.14 | Модалки билдера | Свести dialogs на `ui/Modal` |
| 2.15 | Kit gaps | ~~Radio, Chip, Segmented, Toast, Skeleton~~ — закрыто в 2.0; остаётся Card (намеренно нет) / Timeline-примитив |
| 2.16 | Tokens cleanup | Развести sage aliases; logo-dot = terracotta; удалить мёртвые дубли formatMoney; снижать счётчик `design-guard:full` |

Каждый PR: 1–2 экрана, скрины 390/1440 до/после, чек-лист из `design-system.md`, без правок `.env`/БД.

---

## Self-check (этап 1)

- [x] `docs/design-system.md` содержит токены с CSS-именами, типографику, сетку, компоненты с путями, паттерны, тон, чек-лист  
- [x] Таблица аудита покрывает кабинеты шаблонов, владельца, клиентские, auth, публичные, 404, empty  
- [x] Скрины 390 и 1440 лежат в `artifacts/design-audit/` (не логин вместо страницы при auth)  
- [x] План этапа 2 разбит на PR по 1–2 экрана  
- [x] Код экранов не переделывался (только docs + artifacts)
