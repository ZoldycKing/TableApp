/** Иконки приложения и таблиц. Ключ хранится в черновике приложения; `letter` — первая буква названия. */
export const APP_MARK_KEYS = [
  'shop', 'flowers', 'cafe', 'salon', 'barber', 'fitness', 'medical', 'dental', 'car', 'warehouse',
  'delivery', 'orders', 'clients', 'calendar', 'finance', 'tasks', 'realestate', 'education', 'events', 'tools',
  'animals', 'clothes', 'devices', 'documents', 'projects', 'factory', 'rental', 'general',
] as const
export const APP_MARK_LETTER = 'letter' as const
export const APP_MARK_VALUES = [...APP_MARK_KEYS, APP_MARK_LETTER] as const
export type AppMarkKey = (typeof APP_MARK_KEYS)[number]
export type AppMark = (typeof APP_MARK_VALUES)[number]
