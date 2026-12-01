# Локальные шрифты

IBM Plex Sans (оси веса и ширины), IBM Plex Mono и курсив Piazzolla лежат здесь
же и подключаются через `next/font/local`. Наборы ужаты до латиницы и кириллицы
(FontTools `pyftsubset`, woff2). Лицензия — SIL OFL, тексты рядом:
`ibm-plex-OFL.txt`, `ibm-plex-mono-OFL.txt`, `piazzolla-OFL.txt`.

Onest (`onest-variable.ttf`, `--font-onest`) ещё используется в phone-mockup и
части Elaya CSS; подключен из `fonts.ts` / корневого `layout.tsx`. Не удалять,
пока кабинет/маркетинг не переведены целиком на Plex.

Сборка не скачивает CSS или файлы Google Fonts.

Источник исходников (исторический): [Google Fonts](https://github.com/google/fonts).
Рядом с файлами — оригинальные лицензии SIL Open Font License.
