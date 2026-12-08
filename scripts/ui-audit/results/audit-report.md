# Scatta UI audit report

Generated: 2026-12-08T05:30:16.047Z
Base: http://127.0.0.1:3917
HEAD note: 2db10f28

## Counts
- blocker: **2**
- major: **153**
- minor: **22**
- total: **177**

## Proposed fix order (1–2 areas per PR)

1. marketing + template-flower-catalog
2. workspace + template-prokat-runtime
3. template-flower + template-service
4. template-flower-account + preview-podderzhka
5. auth + builder
6. template-support + template-prokat
7. preview-salon + template-dispatch
8. preview-nedvizhimost + preview-zakazy
9. preview-service + preview-prokat
10. preview-zayavki + preview-dostavka
11. preview-sklad + preview-cvety
12. template-projects

## auth

- **major** · `login` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-login-390.png`
- **major** · `login` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-login-1440.png`
- **major** · `reset` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-reset-390.png`
- **major** · `reset` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-reset-1440.png`
- **major** · `signup` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-signup-390.png`
- **major** · `signup` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-auth-signup-1440.png`

## builder

- **major** · `builder-actions` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-actions-390.png`
- **major** · `builder-actions` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-actions-1440.png`
- **major** · `builder-forms` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-forms-390.png`
- **major** · `builder-forms` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-forms-1440.png`
- **major** · `builder-screens` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-screens-390.png`
- **major** · `builder-screens` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-builder-builder-screens-1440.png`

## marketing

- **major** · `404` · 390 · multi-primary-blue: Начать бесплатноНачать | На главную · shot `audit-marketing-404-390.png`
- **major** · `404` · 390 · console-error: Failed to load resource: the server responded with a status of 404 (Not Found) · shot `audit-marketing-404-390.png`
- **major** · `404` · 390 · failed-request: 404 http://127.0.0.1:3917/this-route-does-not-exist-audit · shot `audit-marketing-404-390.png`
- **major** · `404` · 1440 · multi-primary-blue: Начать бесплатноНачать | На главную · shot `audit-marketing-404-1440.png`
- **major** · `404` · 1440 · console-error: Failed to load resource: the server responded with a status of 404 (Not Found) · shot `audit-marketing-404-1440.png`
- **major** · `404` · 1440 · failed-request: 404 http://127.0.0.1:3917/this-route-does-not-exist-audit · shot `audit-marketing-404-1440.png`
- **major** · `features` · 390 · multi-primary-blue: Начать бесплатноНачать | Открыть шаблоны | Выбрать шаблон · shot `audit-marketing-features-390.png`
- **major** · `features` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (13 nodes) · shot `audit-marketing-features-390.png`
- **major** · `features` · 1440 · multi-primary-blue: Начать бесплатноНачать | Открыть шаблоны | Выбрать шаблон · shot `audit-marketing-features-1440.png`
- **major** · `features` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (13 nodes) · shot `audit-marketing-features-1440.png`
- **major** · `help` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-help-390.png`
- **major** · `help` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-help-1440.png`
- **major** · `home` · 390 · multi-primary-blue: Начать бесплатноНачать | Собрать приложение→ | Начать→ · shot `audit-marketing-home-390.png`
- **major** · `home` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (27 nodes) · shot `audit-marketing-home-390.png`
- **major** · `home` · 1440 · multi-primary-blue: Начать бесплатноНачать | Собрать приложение→ | Начать→ · shot `audit-marketing-home-1440.png`
- **major** · `home` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (22 nodes) · shot `audit-marketing-home-1440.png`
- **major** · `how-it-works` · 390 · multi-primary-blue: Начать бесплатноНачать | Загрузить свою таблицу | Загрузить свою таблицу · shot `audit-marketing-how-it-works-390.png`
- **major** · `how-it-works` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-how-it-works-390.png`
- **major** · `how-it-works` · 1440 · multi-primary-blue: Начать бесплатноНачать | Загрузить свою таблицу | Загрузить свою таблицу · shot `audit-marketing-how-it-works-1440.png`
- **major** · `how-it-works` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-how-it-works-1440.png`
- **major** · `legal-privacy` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (3 nodes) · shot `audit-marketing-legal-privacy-390.png`
- **major** · `legal-privacy` · 390 · axe: scrollable-region-focusable: Scrollable region must have keyboard access (1 nodes) · shot `audit-marketing-legal-privacy-390.png`
- **major** · `legal-privacy` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (3 nodes) · shot `audit-marketing-legal-privacy-1440.png`
- **major** · `pricing` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать бесплатно | Начать бесплатно · shot `audit-marketing-pricing-390.png`
- **major** · `pricing` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать бесплатно | Начать бесплатно · shot `audit-marketing-pricing-1440.png`
- **major** · `security` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-security-390.png`
- **major** · `security` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-marketing-security-1440.png`
- **major** · `solutions` · 390 · multi-primary-blue: Начать бесплатноНачать | Открыть шаблоны | Открыть шаблоны · shot `audit-marketing-solutions-390.png`
- **major** · `solutions` · 1440 · multi-primary-blue: Начать бесплатноНачать | Открыть шаблоны | Открыть шаблоны · shot `audit-marketing-solutions-1440.png`
- **major** · `templates` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-marketing-templates-390.png`
- **major** · `templates` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-marketing-templates-1440.png`
- **minor** · `home` · 390 · truncation-no-ellipsis:  · shot `audit-marketing-home-390.png`
- **minor** · `home` · 1440 · truncation-no-ellipsis:  · shot `audit-marketing-home-1440.png`
- **minor** · `home` · 1440 · uneven-card-heights: heights=242,373 · shot `audit-marketing-home-1440.png`

## preview-cvety

- **major** · `preview-cvety` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-cvety-preview-cvety-390.png`
- **major** · `preview-cvety` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-cvety-preview-cvety-1440.png`

## preview-dostavka

- **major** · `preview-dostavka` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-dostavka-preview-dostavka-390.png`
- **major** · `preview-dostavka` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-dostavka-preview-dostavka-1440.png`

## preview-nedvizhimost

- **major** · `preview-nedvizhimost` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-nedvizhimost-preview-nedvizhimost-390.png`
- **major** · `preview-nedvizhimost` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-nedvizhimost-preview-nedvizhimost-1440.png`
- **minor** · `preview-nedvizhimost` · 390 · truncation-no-ellipsis: 14 900 000 ₽ · shot `audit-preview-nedvizhimost-preview-nedvizhimost-390.png`

## preview-podderzhka

- **major** · `preview-podderzhka` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона | Новое обращение · shot `audit-preview-podderzhka-preview-podderzhka-390.png`
- **major** · `preview-podderzhka` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (14 nodes) · shot `audit-preview-podderzhka-preview-podderzhka-390.png`
- **major** · `preview-podderzhka` · 390 · console-error: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information. 

Check the render method of `TemplateShowcase`.  It was passed a child from TemplatesPage. · shot `audit-preview-podderzhka-preview-podderzhka-390.png`
- **major** · `preview-podderzhka` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона | Новое обращение · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **major** · `preview-podderzhka` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (17 nodes) · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **major** · `preview-podderzhka` · 1440 · console-error: Each child in a list should have a unique "key" prop.%s%s See https://react.dev/link/warning-keys for more information. 

Check the render method of `TemplateShowcase`.  It was passed a child from TemplatesPage. · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: Старый сотрудник всё ещё видит разделыОБР-1040 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: Старый сотрудник всё ещё видит разделыОБР-1040 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: На телефоне не видно кнопку ответаОБР-1043 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: На телефоне не видно кнопку ответаОБР-1043 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: У коллеги пропал доступОБР-1039 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: У коллеги пропал доступОБР-1039 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: Ученик не видит домашнее заданиеОБР-1056 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`
- **minor** · `preview-podderzhka` · 1440 · truncation-no-ellipsis: Ученик не видит домашнее заданиеОБР-1056 · shot `audit-preview-podderzhka-preview-podderzhka-1440.png`

## preview-prokat

- **major** · `preview-prokat` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-prokat-preview-prokat-390.png`
- **major** · `preview-prokat` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-prokat-preview-prokat-1440.png`

## preview-salon

- **major** · `preview-salon` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-salon-preview-salon-390.png`
- **major** · `preview-salon` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-salon-preview-salon-1440.png`
- **major** · `preview-salon` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-preview-salon-preview-salon-1440.png`

## preview-service

- **major** · `preview-service` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-service-preview-service-390.png`
- **major** · `preview-service` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-service-preview-service-1440.png`

## preview-sklad

- **major** · `preview-sklad` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-sklad-preview-sklad-390.png`
- **major** · `preview-sklad` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-sklad-preview-sklad-1440.png`

## preview-zakazy

- **major** · `preview-zakazy` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-zakazy-preview-zakazy-390.png`
- **major** · `preview-zakazy` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-zakazy-preview-zakazy-1440.png`

## preview-zayavki

- **major** · `preview-zayavki` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-zayavki-preview-zayavki-390.png`
- **major** · `preview-zayavki` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать с этого шаблона · shot `audit-preview-zayavki-preview-zayavki-1440.png`

## template-dispatch

- **major** · `dispatch-owner` · 390 · overlap: Ремонт щита освещения в актовом залеШкол ∩ Клиенты; Ремонт щита освещения в актовом залеШкол ∩ Заявки; Ремонт щита освещения в актовом залеШкол ∩ Доска дня; Ремонт щита освещения в актовом залеШкол ∩ Мастера · shot `audit-template-dispatch-dispatch-owner-390.png`
- **major** · `dispatch-owner` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (21 nodes) · shot `audit-template-dispatch-dispatch-owner-390.png`
- **major** · `dispatch-owner` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (22 nodes) · shot `audit-template-dispatch-dispatch-owner-1440.png`

## template-flower

- **major** · `flower-delivery` · 390 · overlap: Пн ∩ Сегодня; Вт ∩ Сегодня; Вт ∩ Клиенты; Ср ∩ Клиенты; Чт ∩ Клиенты · shot `audit-template-flower-flower-delivery-390.png`
- **major** · `flower-delivery` · 390 · multi-primary-blue: Сохранить | Пн | Вт | Ср | Чт · shot `audit-template-flower-flower-delivery-390.png`
- **major** · `flower-delivery` · 390 · axe: list: <ul> and <ol> must only directly contain <li>, <script> or <template> elements (1 nodes) · shot `audit-template-flower-flower-delivery-390.png`
- **major** · `flower-delivery` · 1440 · multi-primary-blue: Сохранить | Пн | Вт | Ср | Чт · shot `audit-template-flower-flower-delivery-1440.png`
- **major** · `flower-delivery` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-flower-delivery-1440.png`
- **major** · `flower-delivery` · 1440 · axe: list: <ul> and <ol> must only directly contain <li>, <script> or <template> elements (1 nodes) · shot `audit-template-flower-flower-delivery-1440.png`
- **major** · `flower-home` · 390 · overlap: АлексейДень рождения1× Букет дня — 3× Хр ∩ Сегодня; АлексейДень рождения1× Букет дня — 3× Хр ∩ Клиенты; АлексейДень рождения1× Букет дня — 3× Хр ∩ Склад цветка · shot `audit-template-flower-flower-home-390.png`
- **major** · `flower-home` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-flower-home-390.png`
- **major** · `flower-home` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-flower-flower-home-1440.png`
- **major** · `flower-orders` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-flower-orders-1440.png`
- **major** · `flower-today` · 390 · overlap: АлексейДень рождения1× Букет дня — 3× Хр ∩ Сегодня; АлексейДень рождения1× Букет дня — 3× Хр ∩ Клиенты; АлексейДень рождения1× Букет дня — 3× Хр ∩ Склад цветка · shot `audit-template-flower-flower-today-390.png`
- **major** · `flower-today` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-flower-today-390.png`
- **major** · `flower-today` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-flower-flower-today-1440.png`

## template-flower-account

- **major** · `flower-client-dates` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-account-flower-client-dates-1440.png`
- **major** · `flower-client-orders` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-flower-account-flower-client-orders-390.png`
- **major** · `flower-client-orders` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (3 nodes) · shot `audit-template-flower-account-flower-client-orders-1440.png`
- **major** · `flower-client-profile` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-account-flower-client-profile-1440.png`
- **major** · `flower-storefront` · 390 · overlap: Извиниться ∩ Любая цена; День рождения ∩ Любая цена · shot `audit-template-flower-account-flower-storefront-390.png`
- **major** · `flower-storefront` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-account-flower-storefront-390.png`
- **major** · `flower-storefront` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-account-flower-storefront-1440.png`

## template-flower-catalog

- **blocker** · `flower-kassa` · 390 · axe: aria-required-children: Certain ARIA roles must contain particular children (1 nodes) · shot `audit-template-flower-catalog-flower-kassa-390.png`
- **blocker** · `flower-kassa` · 1440 · axe: aria-required-children: Certain ARIA roles must contain particular children (1 nodes) · shot `audit-template-flower-catalog-flower-kassa-1440.png`
- **major** · `flower-catalog` · 390 · overlap: Гербера оранжеваяЦветы20 штЦветы2070,00  ∩ Сегодня; Гербера оранжеваяЦветы20 штЦветы2070,00  ∩ Клиенты; Гербера оранжеваяЦветы20 штЦветы2070,00  ∩ Склад цветка; Гербера оранжеваяЦветы20 штЦветы2070,00  ∩ Приёмка; Гербера оранжеваяЦветы20 штЦветы2070,00  ∩ Ещё · shot `audit-template-flower-catalog-flower-catalog-390.png`
- **major** · `flower-catalog` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-catalog-flower-catalog-390.png`
- **major** · `flower-catalog` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-flower-catalog-flower-catalog-1440.png`
- **major** · `flower-checkout` · 390 · console-error: Maximum update depth exceeded. This can happen when a component calls setState inside useEffect, but useEffect either doesn't have a dependency array, or one of the dependencies changes on every render. · shot `audit-template-flower-catalog-flower-checkout-390.png`
- **major** · `flower-checkout` · 390 · console-error: %o

%s Error: Maximum update depth exceeded. This can happen when a component repeatedly calls setState inside componentWillUpdate or componentDidUpdate. React limits the number of nested updates to prevent infinite loops.
    at getRootForUpdatedFiber (http://127.0.0.1:3917/_next/static/chunks/0a3s_next_dist_compiled_react-dom_1feqyy3._.js:2774:171)
    at enqueueConcurrentHookUpdate (http://127. · shot `audit-template-flower-catalog-flower-checkout-390.png`
- **major** · `flower-checkout` · 1440 · console-error: %o

%s Error: Maximum update depth exceeded. This can happen when a component repeatedly calls setState inside componentWillUpdate or componentDidUpdate. React limits the number of nested updates to prevent infinite loops.
    at getRootForUpdatedFiber (http://127.0.0.1:3917/_next/static/chunks/0a3s_next_dist_compiled_react-dom_1feqyy3._.js:2774:171)
    at enqueueConcurrentHookUpdate (http://127. · shot `audit-template-flower-catalog-flower-checkout-1440.png`
- **major** · `flower-kassa` · 390 · overlap: ЭвкалиптСвежий22 шт60,00 ₽/шт ∩ Букет пуст; Бумага крафт31 шт40,00 ₽/шт ∩ Букет пуст; Бумага крафт31 шт40,00 ₽/шт ∩ Сегодня; Бумага крафт31 шт40,00 ₽/шт ∩ Клиенты; Бумага крафт31 шт40,00 ₽/шт ∩ Склад цветка · shot `audit-template-flower-catalog-flower-kassa-390.png`
- **major** · `flower-kassa` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-flower-catalog-flower-kassa-390.png`
- **major** · `flower-kassa` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-flower-catalog-flower-kassa-1440.png`

## template-projects

- **major** · `projects-owner` · 390 · overlap: Список показаний счётчиковКабинет жильца ∩ Клиенты; Список показаний счётчиковКабинет жильца ∩ Задачи; Список показаний счётчиковКабинет жильца ∩ Доска; Список показаний счётчиковКабинет жильца ∩ Гант; Список показаний счётчиковКабинет жильца ∩ Ещё · shot `audit-template-projects-projects-owner-390.png`
- **major** · `projects-owner` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (6 nodes) · shot `audit-template-projects-projects-owner-1440.png`

## template-prokat

- **major** · `prokat-client` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-prokat-client-390.png`
- **major** · `prokat-client` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-prokat-prokat-client-1440.png`
- **major** · `prokat-owner` · 390 · overlap: SUP Red Paddle 10'6"ПР-1003Просрочен воз ∩ BUTTON; Горный велосипед Trek Marlin 7, Детский  ∩ BUTTON; Горный велосипед Trek Marlin 7, Детский  ∩ Сегодня; Горный велосипед Trek Marlin 7, Детский  ∩ Брони; Горный велосипед Trek Marlin 7, Детский  ∩ Занятость · shot `audit-template-prokat-prokat-owner-390.png`
- **major** · `prokat-owner` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-prokat-prokat-owner-390.png`
- **major** · `prokat-owner` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (5 nodes) · shot `audit-template-prokat-prokat-owner-1440.png`

## template-prokat-runtime

- **major** · `prokat-bookings` · 390 · overlap: SUP Red Paddle 10'6"ПР-1003Просрочен воз ∩ BUTTON; Горный велосипед Trek Marlin 7, детский  ∩ BUTTON; Городской велосипед ElectraПР-1005Выдано ∩ BUTTON; Городской велосипед ElectraПР-1005Выдано ∩ Сегодня; Городской велосипед ElectraПР-1005Выдано ∩ Брони · shot `audit-template-prokat-runtime-prokat-bookings-390.png`
- **major** · `prokat-bookings` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-prokat-runtime-prokat-bookings-390.png`
- **major** · `prokat-bookings` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (5 nodes) · shot `audit-template-prokat-runtime-prokat-bookings-1440.png`
- **major** · `prokat-catalog` · 390 · overlap: Забронировать ∩ Каталог; Забронировать ∩ Кабинет · shot `audit-template-prokat-runtime-prokat-catalog-390.png`
- **major** · `prokat-catalog` · 390 · multi-primary-blue: Забронировать | Забронировать | Забронировать | Забронировать | Забронировать · shot `audit-template-prokat-runtime-prokat-catalog-390.png`
- **major** · `prokat-catalog` · 1440 · multi-primary-blue: Забронировать | Забронировать | Забронировать | Забронировать | Забронировать · shot `audit-template-prokat-runtime-prokat-catalog-1440.png`
- **major** · `prokat-catalog` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-runtime-prokat-catalog-1440.png`
- **major** · `prokat-client-booking` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-runtime-prokat-client-booking-390.png`
- **major** · `prokat-client-booking` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-prokat-runtime-prokat-client-booking-1440.png`
- **major** · `prokat-client-list` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-runtime-prokat-client-list-390.png`
- **major** · `prokat-client-list` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-runtime-prokat-client-list-1440.png`
- **major** · `prokat-dashboard` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-prokat-runtime-prokat-dashboard-390.png`
- **major** · `prokat-dashboard` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (3 nodes) · shot `audit-template-prokat-runtime-prokat-dashboard-1440.png`
- **major** · `prokat-timeline` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-prokat-runtime-prokat-timeline-390.png`
- **major** · `prokat-timeline` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (9 nodes) · shot `audit-template-prokat-runtime-prokat-timeline-1440.png`
- **minor** · `prokat-dashboard` · 390 · uneven-button-heights: heights=54,32 · shot `audit-template-prokat-runtime-prokat-dashboard-390.png`
- **minor** · `prokat-dashboard` · 1440 · uneven-button-heights: heights=37,32 · shot `audit-template-prokat-runtime-prokat-dashboard-1440.png`

## template-service

- **major** · `service-client` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (7 nodes) · shot `audit-template-service-service-client-390.png`
- **major** · `service-client` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (7 nodes) · shot `audit-template-service-service-client-1440.png`
- **major** · `service-client-empty` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-service-service-client-empty-390.png`
- **major** · `service-client-empty` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (2 nodes) · shot `audit-template-service-service-client-empty-1440.png`
- **major** · `service-owner` · 390 · overlap: Смартфон Xiaomi 12РМ-1046В работеПросроч ∩ BUTTON · shot `audit-template-service-service-owner-390.png`
- **major** · `service-owner` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (25 nodes) · shot `audit-template-service-service-owner-390.png`
- **major** · `service-owner` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (25 nodes) · shot `audit-template-service-service-owner-1440.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Смартфон Xiaomi 12 · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Кофемашина Jura E8 · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Ждём запчастиПросрочено 1 день12 000 ₽ · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Кофемашина DeLonghi Magnifica · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Готово к выдачеЖдёт выдачи 1 день11 500 ₽ · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Игровая приставка PS5 · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Стиральная машина Bosch WLG · shot `audit-template-service-service-owner-390.png`
- **minor** · `service-owner` · 390 · truncation-no-ellipsis: Готово к выдачеЖдёт выдачи3 000 ₽ · shot `audit-template-service-service-owner-390.png`

## template-support

- **major** · `support-client-preview` · 390 · overlap: Ирина Петрова6 обращений ∩ Открытые (4); Ирина Петрова6 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Пётр Орлов6 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Ольга Семёнова5 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Ольга Семёнова5 обращений ∩ Выгрузка в Excel обрезает строкиОБР-1049 · shot `audit-template-support-support-client-preview-390.png`
- **major** · `support-client-preview` · 1440 · overlap: Ирина Петрова6 обращений ∩ Открытые (4); Ирина Петрова6 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Пётр Орлов6 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Ольга Семёнова5 обращений ∩ Не открывается кабинетОБР-1048Доступ в к; Ольга Семёнова5 обращений ∩ Выгрузка в Excel обрезает строкиОБР-1049 · shot `audit-template-support-support-client-preview-1440.png`
- **major** · `support-client-preview` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-template-support-support-client-preview-1440.png`
- **major** · `support-owner` · 390 · overlap: Старый сотрудник всё ещё видит разделыОБ ∩ ⋯; На телефоне не видно кнопку ответаОБР-10 ∩ ⋯; У коллеги пропал доступОБР-1039В работеС ∩ ⋯; Ученик не видит домашнее заданиеОБР-1056 ∩ ⋯; Ученик не видит домашнее заданиеОБР-1056 ∩ Сегодня · shot `audit-template-support-support-owner-390.png`
- **major** · `support-owner` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (4 nodes) · shot `audit-template-support-support-owner-390.png`
- **major** · `support-owner` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (17 nodes) · shot `audit-template-support-support-owner-1440.png`

## workspace

- **major** · `apps` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-apps-390.png`
- **major** · `apps` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-apps-1440.png`
- **major** · `apps-new` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-apps-new-390.png`
- **major** · `apps-new` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-apps-new-1440.png`
- **major** · `import` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-import-390.png`
- **major** · `import` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-import-1440.png`
- **major** · `messages` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-messages-390.png`
- **major** · `messages` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-messages-1440.png`
- **major** · `setup` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-setup-390.png`
- **major** · `setup` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-setup-1440.png`
- **major** · `tables` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-tables-390.png`
- **major** · `tables` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-tables-1440.png`
- **major** · `tariffs` · 390 · multi-primary-blue: Начать бесплатноНачать | Начать бесплатно | Начать бесплатно · shot `audit-workspace-tariffs-390.png`
- **major** · `tariffs` · 1440 · multi-primary-blue: Начать бесплатноНачать | Начать бесплатно | Начать бесплатно · shot `audit-workspace-tariffs-1440.png`
- **major** · `team` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-team-390.png`
- **major** · `team` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-team-1440.png`
- **major** · `usage` · 390 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-usage-390.png`
- **major** · `usage` · 1440 · axe: color-contrast: Elements must meet minimum color contrast ratio thresholds (1 nodes) · shot `audit-workspace-usage-1440.png`
