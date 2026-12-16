import type { AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { STARTER_TEMPLATES } from '@/lib/templates/catalog'

export type BuilderAiAppContext = {
  appName: string
  screenCount: number
  screens: { id: string; name: string; home: boolean }[]
  tables: { id: string; name: string; fields: { id: string; name: string; type: string }[] }[]
  isBlank: boolean
  templates: { id: string; name: string }[]
}

export function buildBuilderAiContext(
  app: AppV2,
  tables: readonly BuilderV2Table[],
): BuilderAiAppContext {
  const isBlank = !app.screens.some(screen => screen.rootIds.length)
    && app.nodes.length === 0
    && app.sources.length === 0
  return {
    appName: app.name,
    screenCount: app.screens.length,
    screens: app.screens.map(screen => ({
      id: screen.id,
      name: screen.name,
      home: app.homeScreenId === screen.id,
    })),
    tables: tables.map(table => ({
      id: table.id,
      name: table.name,
      fields: table.fields.slice(0, 24).map(field => ({
        id: field.id,
        name: field.name,
        type: field.type,
      })),
    })),
    isBlank,
    templates: STARTER_TEMPLATES.map(template => ({ id: template.id, name: template.name })),
  }
}

export function builderAiSystemPrompt(context: BuilderAiAppContext): string {
  return [
    'Ты помощник конструктора приложений Scatta.',
    'Отвечай только на русском. Не упоминай окружение, mock, API-ключи и технические детали сервера.',
    'Верни строго один JSON-объект без пояснений вне JSON:',
    '{"message":"текст пользователю","proposal":null|{"kind":"clarify","question":"...","chips":["..."]}|{"kind":"change","summary":"...","operations":[...]}}',
    'Операции change: rename_app, add_screen, rename_screen, set_home, add_collection, add_form, build_starter, add_field, add_form_input.',
    'Для таблиц указывай tableId из контекста или tableName. Не выдумывай id.',
    'Если не хватает данных — clarify с 2–4 короткими chips.',
    'Если приложение пустое и есть таблицы — можно предложить build_starter.',
    'Ближайшие шаблоны каталога учитывай в тексте, но операции строятся на экранах/блоках конструктора.',
    `Контекст: ${JSON.stringify(context)}`,
  ].join('\n')
}
