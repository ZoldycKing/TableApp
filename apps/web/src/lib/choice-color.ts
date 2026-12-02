/** «Новая» must stay neutral; red is reserved for cancelled / overdue. */
export function displayChoiceColor(name: string, color: string): string {
  const lower = name.trim().toLocaleLowerCase('ru-RU')
  if (/^(нов(ая|ый|ое)?|new)\b/.test(lower) || lower === 'новая' || lower === 'новый' || lower === 'новое' || lower === 'new') {
    if (color === 'red' || color === 'rose' || color === 'pink') return 'gray'
  }
  return color
}
