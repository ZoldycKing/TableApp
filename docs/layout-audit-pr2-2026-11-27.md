# PR 2 — аудит вёрстки (follow-up до мержа #55)

Проверено **34 маршрута × 5 ширин = 170 комбинаций**, плюс редактор `/apps/[id]` с открытыми меню/модалкой и account-popover.

Замеры: пересечения bounding boxes видимых `button` / `a` / `h1–h3` / `label` / иконок (без parent/child и без sticky-tab vs контент), `scrollWidth > clientWidth` без намеренного ellipsis, `pageerror` / console error / Next «N Issue».

## Метрики до / после этого follow-up

| Метрика | До | После |
| --- | ---: | ---: |
| Ошибки консоли (ERR_CONNECTION_REFUSED Agentation + прочее) | **58** (~29 маршрутов × 2) | **0** |
| Hydration / Next «1 Issue» | **да** (preview @390 и др.) | **0** |
| Наложения (сырой bounding-box, 170+) | **201** (вкл. модалки/открытые меню) | **70** |
| Наложения на базовых страницах без intentional open | **23** | **~14*** |
| Обрезанный текст без ellipsis | 9 | **0** |

\*Оставшиеся — в основном FAB «Новая бронь» над карточками и guided-tour overlay в конструкторе; не горизонтальные налезания в шапке.

## Что починено в этом раунде

1. **Hydration / Next «1 Issue»**: `matchMedia` убран из `useState` в `AppFrame` и prokat/projects hooks — SSR и первый клиентский кадр совпадают.
2. **Agentation**: тулбар монтируется только при `NEXT_PUBLIC_AGENTATION_URL` — больше нет `ERR_CONNECTION_REFUSED` на `:4747` и красной плашки Next.
3. **Account / details**: `.account > div { display: grid }` перекрывал UA-скрытие закрытого `<details>` — меню «Сменить почту» всегда лежало поверх каталога. То же для `moreActions` / `hoursMenu`.
4. **Превью 390 — тройная вложенность**: убраны mat/radius у standalone preview, `data-shell-panel` на shop panel, без второго/третьего padding; остаётся один inset **16px** у `.content`.
5. Имена в projects: `text-overflow: ellipsis` на `.personLine`.

## Скрины до / после

| # | Кейс | До | После |
| --- | --- | --- | --- |
| 1 | apps-preview @390 (Issue + рамки) | `report/apps-preview-390-before.png` | `report/apps-preview-390-after.png` |
| 2 | published @390 (account overlay) | `report/published-390-before.png` | `report/published-390-after.png` |
| 3 | apps-list @390 | `report/apps-list-390-before.png` | `report/apps-list-390-after.png` |
| 4 | support-shot @390 | `report/support-shot-390-before.png` | `report/support-shot-390-after.png` |
| 5 | dispatch-shot @390 | `report/dispatch-shot-390-before.png` | `report/dispatch-shot-390-after.png` |
| 6 | published @768 | `report/published-768-before.png` | `report/published-768-after.png` |

Полный прогон after: `/tmp/audit-followup-after.json`.
