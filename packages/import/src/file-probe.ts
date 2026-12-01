/**
 * Каталог A: проблемы самого файла — до разбора листов.
 *
 * Здесь решаются вопросы «откроется ли книга» и «что в ней лишнее»: пароль,
 * битый архив, старый .xls, макросы, сводные, картинки, кодировка и разделитель
 * CSV. Сообщения рассчитаны на человека, а не на лог библиотеки.
 */

import {
  decodeBytes,
  detectDelimiter,
  detectEncoding,
  type Delimiter,
  type Encoding,
} from './csv'

/** OLE Compound Document — так Excel шифрует книгу с паролем. */
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]

/** ZIP local file header — .xlsx/.xlsm без шифрования. */
const ZIP_MAGIC = [0x50, 0x4b]

export type FileIssue =
  | { kind: 'xls' }
  | { kind: 'password' }
  | { kind: 'corrupt'; detail?: string }
  | { kind: 'empty' }
  | { kind: 'encoding'; detected: Encoding }
  | { kind: 'delimiter'; detected: Delimiter }
  | { kind: 'macros' }
  | { kind: 'pivots'; count: number }
  | { kind: 'images'; count: number }

export type FileProbe = {
  /** Если задано — файл дальше не разбираем. */
  fatal: string | null
  issues: FileIssue[]
  encoding?: Encoding
  delimiter?: Delimiter
}

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  if (bytes.length < magic.length) return false
  return magic.every((byte, index) => bytes[index] === byte)
}

function looksLikeOle(bytes: Uint8Array): boolean {
  return startsWith(bytes, OLE_MAGIC)
}

function looksLikeZip(bytes: Uint8Array): boolean {
  return startsWith(bytes, ZIP_MAGIC)
}

/**
 * Простой обход ZIP central directory без полного inflate: ищем имена
 * записей (pivotCache, media/). Для повреждённого архива возвращаем null —
 * полный разбор exceljs потом даст понятную ошибку.
 */
function zipEntryNames(bytes: Uint8Array): string[] | null {
  if (!looksLikeZip(bytes)) return null
  const text = new TextDecoder('latin1').decode(bytes)
  const names: string[] = []
  const re = /PK\x01\x02[\s\S]{24}([\x00-\xff]{2})([\x00-\xff]{2})[\s\S]{16}([\x00-\xff]+)/g
  // Надёжнее — искать известные пути прямо в байтах как latin1-подстроки.
  const markers = [
    'xl/media/',
    'xl/pivotCache/',
    'xl/pivotTables/',
    'xl/vbaProject.bin',
    'xl/drawings/',
  ]
  for (const marker of markers) {
    let from = 0
    while (from < text.length) {
      const at = text.indexOf(marker, from)
      if (at < 0) break
      // Имя до следующего нуля или кавычки/контрола.
      let end = at
      while (end < text.length && text.charCodeAt(end) >= 32 && text.charCodeAt(end) < 127) end += 1
      names.push(text.slice(at, end))
      from = at + marker.length
    }
  }
  return names
}

function countMatching(names: readonly string[], prefix: string): number {
  const unique = new Set(
    names
      .filter((name) => name.startsWith(prefix))
      .map((name) => name.replace(/\?.*/, '')),
  )
  return unique.size
}

/** Сообщение по проблеме файла — для жёлтого блока или фатальной ошибки. */
export function fileIssueText(issue: FileIssue): string {
  switch (issue.kind) {
    case 'xls':
      return 'Формат .xls не читается. Откройте файл в Excel и сохраните как .xlsx или CSV.'
    case 'password':
      return 'Файл защищён паролем. Снимите защиту в Excel и сохраните книгу заново как .xlsx.'
    case 'corrupt':
      return issue.detail
        ? `Файл не открывается: ${issue.detail}. Откройте его в Excel и сохраните заново как .xlsx.`
        : 'Файл повреждён или это не книга Excel. Откройте его в Excel и сохраните заново как .xlsx.'
    case 'empty':
      return 'Файл пуст.'
    case 'encoding':
      return issue.detected === 'windows-1251'
        ? 'Кодировка CSV — Windows-1251 (как в русском Excel). Текст прочитан в этой кодировке.'
        : 'Кодировка CSV — UTF-8.'
    case 'delimiter': {
      const label: Record<Delimiter, string> = {
        ';': 'точка с запятой',
        ',': 'запятая',
        '\t': 'табуляция',
        '|': 'вертикальная черта',
      }
      return `Разделитель колонок — ${label[issue.detected]}.`
    }
    case 'macros':
      return 'В книге есть макросы. Они не выполняются и в таблицу не попадают.'
    case 'pivots':
      return issue.count === 1
        ? 'В книге есть сводная таблица. В импорт уходят только значения ячеек, не сама сводная.'
        : `В книге ${issue.count} сводных таблиц. В импорт уходят только значения ячеек.`
    case 'images':
      return issue.count === 1
        ? 'В книге есть картинка. Изображения не импортируются.'
        : `В книге ${issue.count} картинок. Изображения не импортируются.`
  }
}

/** Рекомендуемое действие для жёлтого блока (кнопка secondary). */
export function fileIssueAction(issue: FileIssue): string | null {
  switch (issue.kind) {
    case 'xls':
      return 'Сохранить как .xlsx'
    case 'password':
      return 'Снять пароль в Excel'
    case 'corrupt':
      return 'Сохранить заново как .xlsx'
    case 'macros':
    case 'pivots':
    case 'images':
      return 'Продолжить без них'
    case 'encoding':
    case 'delimiter':
      return 'Оставить как определено'
    case 'empty':
      return null
  }
}

/**
 * Осмотр файла до exceljs.
 *
 * `fatal` — пароль, .xls, пустой файл: дальше идти некуда.
 * Мягкие `issues` (макросы, картинки, сводные, кодировка) показываются
 * жёлтым блоком и не останавливают разбор.
 */
export function probeFile(bytes: Uint8Array, filename: string): FileProbe {
  const name = filename.trim()
  const issues: FileIssue[] = []

  if (bytes.length === 0) {
    return { fatal: fileIssueText({ kind: 'empty' }), issues: [{ kind: 'empty' }] }
  }

  if (/\.xls$/i.test(name) && !/\.xlsx$/i.test(name) && !/\.xlsm$/i.test(name)) {
    const issue: FileIssue = { kind: 'xls' }
    return { fatal: fileIssueText(issue), issues: [issue] }
  }

  if (looksLikeOle(bytes)) {
    const issue: FileIssue = { kind: 'password' }
    return { fatal: fileIssueText(issue), issues: [issue] }
  }

  if (/\.csv$/i.test(name) || (!/\.xlsx?m?$/i.test(name) && !looksLikeZip(bytes))) {
    // CSV (или «похоже на текст»): кодировка и разделитель.
    const encoding = detectEncoding(bytes)
    const text = decodeBytes(bytes)
    const delimiter = detectDelimiter(text)
    issues.push({ kind: 'encoding', detected: encoding })
    issues.push({ kind: 'delimiter', detected: delimiter })
    if (text.trim() === '') {
      return { fatal: fileIssueText({ kind: 'empty' }), issues: [{ kind: 'empty' }, ...issues] }
    }
    return { fatal: null, issues, encoding, delimiter }
  }

  if (/\.xlsm$/i.test(name)) issues.push({ kind: 'macros' })

  if (!looksLikeZip(bytes)) {
    const issue: FileIssue = { kind: 'corrupt', detail: 'нет сигнатуры ZIP' }
    return { fatal: fileIssueText(issue), issues: [issue] }
  }

  const entries = zipEntryNames(bytes) ?? []
  if (entries.some((entry) => entry.includes('vbaProject.bin'))) {
    if (!issues.some((issue) => issue.kind === 'macros')) issues.push({ kind: 'macros' })
  }
  const pivots = countMatching(entries, 'xl/pivotTables/') || countMatching(entries, 'xl/pivotCache/')
  if (pivots > 0) issues.push({ kind: 'pivots', count: pivots })
  const images = countMatching(entries, 'xl/media/')
  if (images > 0) issues.push({ kind: 'images', count: images })

  return { fatal: null, issues }
}

/**
 * Переводит сырую ошибку exceljs в понятное сообщение.
 * Пароль и битый ZIP узнаём и здесь — на случай, если probe пропустили.
 */
export function explainReadFailure(cause: unknown, bytes?: Uint8Array): string {
  if (bytes && looksLikeOle(bytes)) return fileIssueText({ kind: 'password' })
  const detail = cause instanceof Error ? cause.message : ''
  if (/password|encrypt|encrypted|agile/i.test(detail)) return fileIssueText({ kind: 'password' })
  if (/zip|central directory|corrupt|end of data|invalid signature/i.test(detail)) {
    return fileIssueText({ kind: 'corrupt' })
  }
  return detail
    ? `Не удалось прочитать книгу: ${detail}`
    : fileIssueText({ kind: 'corrupt' })
}
