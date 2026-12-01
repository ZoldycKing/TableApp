# Self-check: import catalog A+B (#73) — review fixes

## Base
- Branch `cursor/import-catalog-ab-7000` on `main`, no stack.

## Review fixes
1. Yellow blocks: secondary compact actions (32px); row layout ≥960px; only «Исправить автоматически» is primary.
2. >4 open problems → first 3 + «Ещё N» (падежи via `problemsWord`).
3. File formats aligned: subtitle and dropzone both `.xlsx, .xlsm, .csv`; `.xls` fatal with save-as-.xlsx advice.
4. Password/corrupt/xls error inside dropzone (`data-error`): name, reason, «Выбрать другой файл».

## Checks
- vitest import-screen + file-probe: passed
- vitest structure + import-plan: passed
- `apps/web` `tsc --noEmit`: 0
- `pnpm design-guard:ci`: 0

## Screenshots
- `catalog-structure-1440.png` / `catalog-structure-more-1440.png` (свёрнутое «Ещё N»)
- `catalog-structure-390.png`
- `catalog-structure-dark-1440.png`
- `catalog-structure-autofixed-1440.png`
- `catalog-password-1440.png` / `catalog-password-390.png`
