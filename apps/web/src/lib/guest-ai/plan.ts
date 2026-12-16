import type { GuestAiReply, GuestAiSheetPreview } from '@tableapp/schema'
import type { BuilderAiOp } from '@tableapp/schema'

export type GuestPlanTable = {
  id?: string
  name: string
  fields: { id?: string; name: string; type?: string }[]
}

/** Русское имя экрана из запроса гостя или имени таблицы. */
export function suggestGuestScreenName(userText: string, tableName: string): string {
  const text = userText.toLowerCase()
  if (/заявк/i.test(text)) return 'Заявки'
  if (/заказ/i.test(text)) return 'Заказы'
  if (/клиент/i.test(text)) return 'Клиенты'
  if (/задач/i.test(text)) return 'Задачи'
  if (/лид|lead/i.test(text)) return 'Заявки'
  if (/[а-яё]/i.test(tableName)) return tableName.slice(0, 80)
  if (/lead/i.test(tableName)) return 'Заявки'
  if (/order/i.test(tableName)) return 'Заказы'
  if (/client|customer/i.test(tableName)) return 'Клиенты'
  return tableName.slice(0, 80) || 'Список'
}

function looksLikeStatus(name: string): boolean {
  return /статус|status|состоян/i.test(name)
}

/**
 * Правдоподобный ответ гостю: что поняли из таблицы и какие экраны/поля соберём.
 * Без служебного текста mock-адаптера. Операции конкретные (не build_starter).
 */
export function planGuestAiReply(input: {
  text: string
  preview: GuestAiSheetPreview | null
  table?: GuestPlanTable | null
}): GuestAiReply {
  const text = input.text.trim()
  const table = input.table
  const preview = input.preview
  const columns = table?.fields.map(field => field.name)
    ?? preview?.columns
    ?? []
  const tableName = (table?.name || preview?.sheetName || 'Таблица').slice(0, 120)
  const rowCount = preview?.rowCount ?? 0
  const tableId = table?.id

  if (!columns.length) {
    return {
      message: text
        ? `Понял запрос: «${text.slice(0, 160)}». Чтобы предложить экраны, нужна таблица с колонками — приложите файл или опишите поля.`
        : 'Опишите приложение или приложите таблицу — предложу конкретные экраны.',
      proposal: {
        kind: 'clarify',
        question: 'С чего начнём?',
        chips: ['Загрузить таблицу', 'Учёт заявок', 'Для клиентов', 'Для команды'],
      },
    }
  }

  const screenName = suggestGuestScreenName(text, tableName)
  const fieldList = columns.slice(0, 8).join(', ')
  const statusCol = columns.find(looksLikeStatus)
  const operations: BuilderAiOp[] = [
    {
      op: 'add_collection',
      ...(tableId ? { tableId } : {}),
      tableName,
      newScreenName: screenName,
    },
    {
      op: 'add_form',
      ...(tableId ? { tableId } : {}),
      tableName,
      screenName,
    },
  ]

  if (statusCol && table && !table.fields.some(field => field.name === statusCol && field.type === 'single_select')) {
    // Поле уже есть после импорта — подсказка про форму, без дубля колонки.
    operations.push({
      op: 'add_form_input',
      fieldName: statusCol,
      ...(table.fields.find(field => field.name === statusCol)?.id
        ? { fieldId: table.fields.find(field => field.name === statusCol)!.id }
        : {}),
    })
  }

  const rowsNote = rowCount > 0 ? `${rowCount} ${rowCount === 1 ? 'строка' : rowCount < 5 ? 'строки' : 'строк'}` : 'данные'
  const message = [
    `В таблице «${tableName}» вижу ${rowsNote} и колонки: ${fieldList}. `,
    text ? `По запросу «${text.slice(0, 120)}» ` : '',
    `соберу экран «${screenName}» со списком этих полей и формой новой записи`,
    statusCol ? `, а «${statusCol}» покажу в карточке списка и в форме` : '',
    '.',
  ].join('')

  const summaryParts = [
    `+ Экран «${screenName}» — список (${fieldList})`,
    '+ Форма новой записи',
  ]
  if (statusCol) summaryParts.push(`+ Поле «${statusCol}» в форме`)

  return {
    message: message.slice(0, 4000),
    proposal: {
      kind: 'change',
      summary: summaryParts.join('. ').slice(0, 1200),
      operations,
    },
  }
}
