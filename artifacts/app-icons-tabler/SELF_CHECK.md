# Self-check: Tabler app icons

## Scope
Replace all 28 handmade `APP_GLYPHS` with Tabler Icons (MIT outline) vendored paths.
Business accent colors the mark + soft tile; shell/UI chrome stays primary/neutral.

## Mapping (key → Tabler outline)
| key | Tabler | RU |
|---|---|---|
| shop | building-store | Магазин |
| flowers | flower | Цветы |
| cafe | coffee | Кафе |
| salon | scissors | Салон красоты |
| barber | razor | Барбершоп |
| fitness | barbell | Фитнес |
| medical | medical-cross | Медицина |
| dental | dental | Стоматология |
| car | car | Автосервис |
| warehouse | building-warehouse | Склад |
| delivery | truck-delivery | Доставка |
| orders | clipboard-list | Заказы |
| clients | users | Клиенты |
| calendar | calendar-event | Запись |
| finance | wallet | Финансы |
| tasks | checklist | Задачи |
| realestate | home | Недвижимость |
| education | school | Обучение |
| events | ticket | Мероприятия |
| tools | tool | Ремонт |
| animals | paw | Животные |
| clothes | shirt | Одежда |
| devices | device-desktop | Техника |
| documents | file-text | Документы |
| projects | layout-kanban | Проекты |
| factory | building-factory-2 | Производство |
| rental | bike | Прокат |
| general | apps | Общее |

## License
- `THIRD_PARTY_LICENSES/TABLER_ICONS_LICENSE` (MIT)
- `apps/web/src/components/ui/tabler/LICENSE`
- No `@tabler/icons` runtime dependency — paths copied into `app-icon-glyphs.tsx`

## Style
- stroke `currentColor`, width `2` / 24, round caps/joins, fill none
- Soft tile: `--sc-brand-soft` / night soft; mark: brand-text (dark: mix 58% white for ≥3:1)

## Color / live preview
- `AppIcon accent` → `builderV2AccentBrandVars` → `--tile-*`
- Picker + appearance settings pass `app.theme.accent`; swatch change re-renders tinted mark
- Apps list (`apps-manager`) passes `app.accent`
- ShellIcon stays primary/neutral (stroke aligned to 2)

## Tests
- `APP_MARK_KEYS` ↔ `APP_GLYPHS` uniqueness
- Accent → brand soft/text tokens
- Dark icon/soft contrast ≥ 3:1 for all accents
- Command: `pnpm exec vitest run apps/web/src/components/ui/app-icon.test.tsx` → 8 passed

## Screenshots
- `icon-set-sheet-light.png` / `icon-set-sheet-dark.png`
- `icon-accents-sheet.png` (5 accents)
- `picker-1440.png` / `picker-390.png`
- `apps-list-1440.png`

## Closed
- PR #74 (manual dental/wallet/tee) closed; this PR replaces that approach from fresh `main`.
