import type { BuilderAiReply } from '@tableapp/schema'
import type { BuilderAiAppContext } from './context'

function findTable(context: BuilderAiAppContext, ...hints: string[]) {
  const lower = hints.map(hint => hint.toLowerCase()).filter(Boolean)
  return context.tables.find(table => lower.some(hint => table.name.toLowerCase().includes(hint)))
    ?? context.tables[0]
}

function findField(table: BuilderAiAppContext['tables'][number] | undefined, ...hints: string[]) {
  if (!table) return undefined
  const lower = hints.map(hint => hint.toLowerCase())
  return table.fields.find(field => lower.some(hint => field.name.toLowerCase().includes(hint)))
}

/**
 * Эвристический план, если модель вернула обычный текст без JSON.
 * Покрывает типовые русские запросы из брифа.
 */
export function planBuilderAiFallback(
  userText: string,
  context: BuilderAiAppContext,
): BuilderAiReply {
  const text = userText.trim().toLowerCase()

  if (!context.tables.length && /(собери|сделай|нужен|приложение|учёт|запись)/i.test(text)) {
    return {
      message: 'Чтобы собрать черновик, нужна хотя бы одна таблица с полями. Загрузите таблицу или ответьте, для кого приложение.',
      proposal: {
        kind: 'clarify',
        question: 'С чего начнём?',
        chips: ['Загрузить таблицу', 'Для клиентов', 'Для команды', 'Учёт заказов'],
      },
    }
  }

  if (/телефон/i.test(text) && /(поле|добав)/i.test(text)) {
    const table = findTable(context, 'клиент', 'запис', 'заказ', 'заявк')
    if (!table) {
      return {
        message: 'Не вижу таблицу, куда добавить телефон. Прикрепите таблицу или уточните название.',
        proposal: {
          kind: 'clarify',
          question: 'В какую таблицу добавить поле «Телефон»?',
          chips: context.tables.slice(0, 4).map(item => item.name),
        },
      }
    }
    const existing = findField(table, 'телефон', 'phone')
    if (existing) {
      return {
        message: `В таблице «${table.name}» поле «${existing.name}» уже есть. Могу добавить его в форму записи.`,
        proposal: {
          kind: 'change',
          summary: `Добавить поле «${existing.name}» в форму на экране записи.`,
          operations: [{ op: 'add_form_input', fieldId: existing.id, fieldName: existing.name }],
        },
      }
    }
    return {
      message: `Добавлю поле «Телефон» в таблицу «${table.name}» и подключу его к форме, если она есть.`,
      proposal: {
        kind: 'change',
        summary: `Добавить поле «Телефон» (телефон) в «${table.name}» и показать его в форме записи.`,
        operations: [
          { op: 'add_field', tableId: table.id, fieldName: 'Телефон', fieldType: 'phone' },
          { op: 'add_form_input', fieldName: 'Телефон' },
        ],
      },
    }
  }

  if (/экран/i.test(text) && /(клиент|запис)/i.test(text)) {
    const table = findTable(context, 'клиент', 'заявк', 'заказ')
    if (!table) {
      return {
        message: 'Нужна таблица с клиентами или заявками. Прикрепите таблицу — предложу экран со списком и формой.',
        proposal: {
          kind: 'clarify',
          question: 'Какую таблицу использовать для экрана?',
          chips: [...context.tables.slice(0, 3).map(item => item.name), 'Загрузить таблицу'],
        },
      }
    }
    const screenName = /клиент/i.test(text) ? 'Клиенты' : table.name
    return {
      message: `Предлагаю экран «${screenName}»: список из «${table.name}» и форма новой записи.`,
      proposal: {
        kind: 'change',
        summary: `Новый экран «${screenName}» со списком и формой по таблице «${table.name}».`,
        operations: [
          { op: 'add_collection', tableId: table.id, tableName: table.name, newScreenName: screenName },
          { op: 'add_form', tableId: table.id, tableName: table.name, screenName },
        ],
      },
    }
  }

  if (/задач/i.test(text) && /(главн|домашн|home)/i.test(text)) {
    const table = findTable(context, 'задач', 'task')
    if (table) {
      return {
        message: `Сделаю экран «Задачи» по таблице «${table.name}» и назначу его главным.`,
        proposal: {
          kind: 'change',
          summary: `Экран «Задачи» со списком «${table.name}» — сделать главным.`,
          operations: [
            { op: 'add_collection', tableId: table.id, tableName: table.name, newScreenName: 'Задачи' },
            { op: 'set_home', matchName: 'Задачи' },
          ],
        },
      }
    }
  }

  if (context.isBlank && context.tables.length && /(собери|сделай|черновик|стартер|шаблон|приложение)/i.test(text)) {
    const primary = findTable(context, 'заказ', 'заявк', 'клиент', 'товар') ?? context.tables[0]!
    const closest = context.templates.find(template =>
      /заказ|заявк|клиент|мастера|салон|crm|учёт/i.test(text + template.name),
    )
    return {
      message: closest
        ? `Ближе всего шаблон «${closest.name}». Соберу стартовые экраны по вашим таблицам, начиная с «${primary.name}».`
        : `Соберу стартовые экраны по таблицам, начиная с «${primary.name}».`,
      proposal: {
        kind: 'change',
        summary: `Стартовая раскладка: списки и карточки по таблицам, первый раздел — «${primary.name}».`,
        operations: [{ op: 'build_starter', primaryTableId: primary.id }],
      },
    }
  }

  if (/(мастер|салон|запис)/i.test(text) && context.tables.length) {
    return {
      message: 'Уточните, что важнее в первой версии — онлайн-запись клиентов или внутренний учёт визитов.',
      proposal: {
        kind: 'clarify',
        question: 'Что сделать в первую очередь?',
        chips: ['Запись клиентов', 'Список визитов', 'Клиенты и контакты', 'Стартовые экраны'],
      },
    }
  }

  if (/(магазин|заказ|статус)/i.test(text) && context.tables.length) {
    const orders = findTable(context, 'заказ', 'заявк')
    if (orders) {
      return {
        message: `Могу собрать экран заказов по «${orders.name}» со списком и формой.`,
        proposal: {
          kind: 'change',
          summary: `Экран «Заказы» со списком и формой по «${orders.name}».`,
          operations: [
            { op: 'add_collection', tableId: orders.id, tableName: orders.name, newScreenName: 'Заказы' },
            { op: 'add_form', tableId: orders.id, tableName: orders.name, screenName: 'Заказы' },
          ],
        },
      }
    }
  }

  if (context.isBlank) {
    return {
      message: 'Опишите задачу или выберите пример ниже. Если есть таблицы — прикрепите одну, и я предложу экраны.',
      proposal: {
        kind: 'clarify',
        question: 'Что собираем?',
        chips: ['Для клиентов', 'Учёт заказов', 'Для команды', 'Загрузить таблицу'],
      },
    }
  }

  return {
    message: 'Могу добавить экран, список, форму или поле. Напишите, что изменить, или выберите вариант.',
    proposal: {
      kind: 'clarify',
      question: 'Что сделать?',
      chips: [
        'Экран со списком',
        'Форма записи',
        'Поле Телефон',
        context.tables[0] ? `Список «${context.tables[0].name}»` : 'Прикрепить таблицу',
      ].filter(Boolean),
    },
  }
}
