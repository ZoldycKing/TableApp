# PR 2 — аудит вёрстки (follow-up до мержа #55)

Проверено **34 маршрута × 5 ширин = 170 комбинаций**, плюс редактор с меню/модалкой, account-popover и конец списка с FAB.

Замеры: пересечения **clip-aware** bounding boxes (с учётом `overflow: hidden/auto` предков) у видимых `button` / `a` / `h1–h3` / `label` / иконок; `scrollWidth > clientWidth` без ellipsis; отдельная проверка конца прокрутки под FAB.

## Итог

| Метрика | Значение |
| --- | ---: |
| **Настоящие наложения** | **0** |
| Исключённые пары (намеренный chrome/оверлей) | 52 |
| FAB: конец списка свободен (390/768) | да |
| Обрезанный текст без ellipsis | 0 |
| Ошибки консоли / hydration / Next Issue | 0 |

### Исключения из проверки (с причиной)

| Причина | Кол-во | Зачем |
| --- | ---: | --- |
| `bottom-nav` | 13 | Нижний таб-бар поверх середины скролла — штатный sticky chrome; отступ снизу у `.content` чистит конец списка |
| `builder-pick-overlay` | 11 | Кнопки «Выбрать элемент …» в режиме редактирования конструктора |
| `marketing-stack` | 11 | Декоративные стопки экранов на `/how-it-works` |
| `open-menu` | 10 | Открытое меню «Ещё действия» / menuitem поверх канвы |
| `fab-floating` | 3 | FAB «Новая бронь» mid-scroll (плавающая кнопка); конец списка проверен отдельно |
| `guided-learning` | 2 | Панель «Первые шаги» |
| `open-account` | 1 | Открытый popover аккаунта |
| `sticky-foot` | 1 | Sticky-футтер действий в списке клиентов |

## Что починено в этом раунде

1. **FAB**: `padding-bottom: 180px` на compact ≤1023 (и ≤759), `scroll-padding-bottom` у body; desktop CTA скрыт при phone-chrome, чтобы не дублировать FAB.
2. **Day board**: `overflow: hidden` на `.dayCal` / `.dayCol`, `z-index` у `.dayDetail` — визиты больше не протекают под панель «Перенести».
3. **Клиенты**: нижний padding у таблицы над sticky-foot.
4. Аудит исключает guided / pick / open menu / account / dialog / marketing stack / bottom-nav / FAB mid-scroll; clip-aware пересечения.

## Скрины после

| # | Кейс | Файл |
| --- | --- | --- |
| 1 | FAB «Новая бронь» — низ timeline @390 | `report/fab-timeline-390-end.png` |
| 2 | FAB — низ «Сегодня» @390 | `report/fab-today-390-end.png` |
| 3 | Preview каталог @390 | `report/apps-preview-390-final.png` |

Полный прогон: `/tmp/audit-final.json` (summary: `realOverlaps: 0`).
