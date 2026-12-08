# Scatta UI audit (audit-only)

Automated Playwright audit of Scatta surfaces. Emits contact-sheet PNGs plus `audit-report.md`. Does **not** change product UI.

Latest run (after #123): `scripts/ui-audit/results/audit-report.md` (also `artifacts/ui-audit/audit-report.md`).

## Viewports

- `390×844` and `1440×900`
- Light only

## Checks (every page)

| Check | Severity default |
| --- | --- |
| Horizontal overflow / document scrollWidth > clientWidth | major |
| Overlapping text/buttons (bbox intersection > 2px) | major |
| Content under mobile tab bar (390) | major |
| Text truncation without ellipsis | minor |
| Uneven card heights in a CSS grid/flex row | minor |
| Uneven button heights in one row | minor |
| Native `<select>` / checkbox / date controls | major |
| Broken images (`naturalWidth===0`) | major |
| Console errors + failed (4xx/5xx) requests | major / blocker |
| axe-core serious+ | major / blocker |
| Hardcoded non-plural Russian (`2 дн`, `1 заказов`, …) | major |
| Owner-only chrome on client (`Конструктор`, `Страница для клиентов`, …) | blocker |
| More than one filled blue primary CTA per screen | major |

## Run

```bash
# requires local web at BASE_URL (default http://127.0.0.1:3917)
# optional fixtures: /tmp/flower-pr6.json, /tmp/prokat-runtime.json, …
BASE_URL=http://127.0.0.1:3917 node scripts/ui-audit/run.mjs

# list routes only
node scripts/ui-audit/run.mjs --list

# one area
node scripts/ui-audit/run.mjs --area marketing
```

Outputs:

- `artifacts/ui-audit/audit-report.md`
- `artifacts/ui-audit/audit-<area>-<page>-<vp>.png` (and contact sheets `audit-<area>-sheet-<vp>.png`)
- copies under `/opt/cursor/artifacts/` when present

## Scope

See `routes.mjs`: marketing, auth, workspace shell, builder, tables/import, settings, every starter template owner/client/storefront (9 base + flower), shot harnesses, 404.
