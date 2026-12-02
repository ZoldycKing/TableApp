import { APP_MARK_KEYS, APP_MARK_LETTER, type AppMark, type AppMarkKey } from '@tableapp/schema/app-marks'

export type ResolvedMark = AppMarkKey | typeof APP_MARK_LETTER

export const APP_MARK_LABELS: Record<AppMark, string> = {
  shop: 'Магазин', flowers: 'Цветы', cafe: 'Кафе', salon: 'Салон красоты', barber: 'Барбершоп',
  fitness: 'Фитнес', medical: 'Медицина', dental: 'Стоматология', car: 'Автосервис', warehouse: 'Склад',
  delivery: 'Доставка', orders: 'Заказы', clients: 'Клиенты', calendar: 'Запись', finance: 'Финансы',
  tasks: 'Задачи', realestate: 'Недвижимость', education: 'Обучение', events: 'Мероприятия', tools: 'Ремонт',
  animals: 'Животные', clothes: 'Одежда', devices: 'Техника', documents: 'Документы', projects: 'Проекты',
  factory: 'Производство', rental: 'Прокат', general: 'Общее', letter: 'Первая буква',
}

/** Шаблоны таблиц и приложений (`templateId`) важнее слов в названии: они задают смысл точнее. */
const TEMPLATE_MARKS: Record<string, AppMarkKey> = {
  crm: 'clients', portal: 'clients', dostavka: 'delivery', katalog: 'shop', nedvizhimost: 'realestate',
  podderzhka: 'tasks', zayavki: 'tasks', proekty: 'projects', proizvodstvo: 'factory', prokat: 'rental',
  salon: 'salon', service: 'car', sklad: 'warehouse', cvety: 'flowers', zakazy: 'orders',
}

/** Порядок важен: более узкие темы идут раньше широких («доставка заказов» — это доставка). */
const KEYWORDS: readonly [AppMarkKey, RegExp][] = [
  ['barber', /барбер|парикмахер|barber/i],
  ['dental', /стомат|dental|зуб/i],
  ['salon', /салон|красот|косметол|маник|beauty|nail|\bspa\b/i],
  ['medical', /медиц|клиник|врач|доктор|больниц|medic|clinic|doctor/i],
  ['fitness', /фитнес|спорт|йога|трениров|gym|fitness|yoga/i],
  ['cafe', /кафе|ресторан|кофе|пицц|бургер|суши|столов|еда\b|cafe|coffee|restaurant|pizza|food/i],
  ['flowers', /цвет|букет|флор|flower|floral/i],
  ['shop', /магазин|маркет|shop|store|market/i],
  ['warehouse', /склад|товар|инвентар|остат|stock|warehouse|inventor/i],
  ['delivery', /доставк|курьер|delivery|courier/i],
  ['car', /авто|машин|шиномонт|мойк|гараж|\bcar\b|garage/i],
  ['orders', /заказ|order/i],
  ['clients', /клиент|crm|контакт|партнёр|партнер|customer|client/i],
  ['calendar', /запис|календар|расписан|брон|визит|booking|schedule|calendar|appointment/i],
  ['finance', /финанс|деньг|бюджет|касс|бухгалт|счёт|счет|finance|money|budget|invoice/i],
  ['tasks', /задач|заявк|todo|\btasks?\b|request/i],
  ['realestate', /недвижим|квартир|риэлт|риелт|real ?estate|property/i],
  ['education', /обучен|курс|школ|урок|учеб|образован|educat|school|course|study/i],
  ['events', /мероприят|событ|ивент|конференц|праздник|event/i],
  ['tools', /ремонт|инструмент|строит|tool|repair/i],
  ['animals', /животн|зоо|ветер|питомц|\bpets?\b|\bvet\b|animal|\bdogs?\b|\bcats?\b/i],
  ['clothes', /одежд|ателье|обув|бутик|fashion|cloth|apparel|shoe/i],
  ['devices', /техник|гаджет|электрон|device|gadget|electronic/i],
  ['documents', /документ|договор|архив|document|contract|archive/i],
  ['projects', /проект|project/i],
  ['factory', /производ|цех|завод|фабрик|factory|production|manufactur/i],
  ['rental', /прокат|rental|\brent\b|\bhire\b/i],
]

export function firstLetter(name: string): string {
  const [letter] = Array.from(name.trim())
  return letter ? letter.toLocaleUpperCase('ru') : '•'
}

export function pickAppIcon({ name, templateId }: { name: string; templateId?: string | null }): ResolvedMark {
  const byTemplate = templateId ? TEMPLATE_MARKS[templateId] : undefined
  if (byTemplate) return byTemplate
  const text = name.trim()
  const byWord = text && KEYWORDS.find(([, pattern]) => pattern.test(text))
  return byWord ? byWord[0] : APP_MARK_LETTER
}

const KNOWN = new Set<string>(APP_MARK_KEYS)

/** Сохранённый выбор побеждает автоподбор; неизвестный или пустой ключ тоже даёт автоподбор. */
export function resolveAppMark(
  mark: string | null | undefined,
  input: { name: string; templateId?: string | null },
): ResolvedMark {
  if (mark === APP_MARK_LETTER) return APP_MARK_LETTER
  if (mark && KNOWN.has(mark)) return mark as AppMarkKey
  return pickAppIcon(input)
}
