# Self-check: import catalog A+B (#73)

## Base
- Rebased onto `main` @ `9520a6d` (Tabler #76), no stack.
- Branch: `cursor/import-catalog-ab-7000`

## Coverage

### A · File
| Case | Status |
| --- | --- |
| CSV encoding UTF-8 / Windows-1251 | probe + soft issue |
| Delimiter `; , \\t \|` | probe + soft issue |
| `.xls` | fatal + fixture `old.xls` |
| Corrupt ZIP | `explainReadFailure` + `corrupt.xlsx` |
| Password OLE | fatal + `password.xls` |
| Macros / pivots / images | soft + `extras.xlsx` |

### B · Structure
| Case | Status |
| --- | --- |
| Header row pick | detect + recommend |
| Multiline / empty / duplicate headers | detect + fix |
| Merges | meta + fix |
| Empty rows / cols | detect + fix |
| Total rows | detect + skip |
| Multi-table | detect + first table |
| Hidden rows / cols | meta + skip/drop |

## Checks (one run)
- `pnpm exec vitest run` file-probe + structure + import-screen + import-plan: **68 passed**
- `apps/web` `tsc --noEmit`: **0**
- `pnpm design-guard:ci`: **0 violations**

## Screenshots (viewport)
- `catalog-structure-1440.png`
- `catalog-structure-390.png`
- `catalog-structure-dark-1440.png`
- `catalog-structure-autofixed-1440.png`
- `catalog-password-1440.png`
- `catalog-password-390.png`
