/** Организационно-правовые формы — не попадают в инициалы («ООО «Ромашка»» → «Р»). */
const ORG_FORMS = new Set([
  'ооо', 'ип', 'зао', 'ао', 'пао', 'оао', 'нко', 'ано', 'гуп', 'муп', 'фгуп', 'тсж', 'пк', 'кфх',
])

function stripPunctuation(token: string) {
  return token
    .replace(/^[«»"'„“”‚‘’()[\]{}<>.…,;:!?/\\|+=*_~`^-]+/u, '')
    .replace(/[«»"'„“”‚‘’()[\]{}<>.…,;:!?/\\|+=*_~`^-]+$/u, '')
}

/** 1–2 буквы из имени; без имени — из id. Пропускает кавычки, пунктуацию и оргформы. */
export function avatarInitials(label?: string, id = '') {
  const source = (label || id || '?').trim()
  const parts = source
    .split(/[\s._@\-–—/\\]+/u)
    .map(stripPunctuation)
    .filter(Boolean)
    .filter(part => !ORG_FORMS.has(part.toLocaleLowerCase('ru-RU')))
  if (parts.length >= 2) {
    const first = Array.from(parts[0]!)[0] ?? ''
    const second = Array.from(parts[1]!)[0] ?? ''
    return `${first}${second}`.toLocaleUpperCase('ru-RU')
  }
  if (parts.length === 1) {
    const letter = Array.from(parts[0]!)[0] ?? '?'
    return letter.toLocaleUpperCase('ru-RU')
  }
  const fallback = Array.from(source)[0] ?? '?'
  return fallback.toLocaleUpperCase('ru-RU')
}
