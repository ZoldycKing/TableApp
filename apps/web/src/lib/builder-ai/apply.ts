import type { BuilderAiOp, BuilderAiProposal } from '@tableapp/schema'
import { validateAppV2, type AppV2 } from '@tableapp/schema/app-v2'
import type { BuilderV2Table } from '@/lib/builder-v2'
import { addNode, editorCatalog, newScreen, replaceNode } from '@/components/builder/v2/model'

function collectionSubtitleFieldId(table: BuilderV2Table, titleFieldId: string) {
  const preferred = table.fields.find(field => field.id !== titleFieldId && field.type === 'phone')
    ?? table.fields.find(field => field.id !== titleFieldId && field.type === 'single_select')
    ?? table.fields.find(field => field.id !== titleFieldId && ['email', 'text', 'date', 'datetime', 'number'].includes(field.type))
  return preferred?.id ?? null
}

export type BuilderAiApplyResult =
  | { ok: true; app: AppV2; createdFields: { tableId: string; fieldName: string; fieldType: string }[] }
  | { ok: false; error: string }

function matchTable(tables: readonly BuilderV2Table[], id?: string, name?: string) {
  if (id) {
    const byId = tables.find(table => table.id === id)
    if (byId) return byId
  }
  if (name) {
    const lower = name.trim().toLowerCase()
    return tables.find(table => table.name.toLowerCase() === lower)
      ?? tables.find(table => table.name.toLowerCase().includes(lower))
  }
  return undefined
}

function matchScreen(app: AppV2, id?: string, name?: string) {
  if (id) {
    const byId = app.screens.find(screen => screen.id === id)
    if (byId) return byId
  }
  if (name) {
    const lower = name.trim().toLowerCase()
    return app.screens.find(screen => screen.name.toLowerCase() === lower)
      ?? app.screens.find(screen => screen.name.toLowerCase().includes(lower))
  }
  return undefined
}

function ensureScreen(app: AppV2, preferredName: string): { app: AppV2; screenId: string } {
  const existing = matchScreen(app, undefined, preferredName)
  if (existing) return { app, screenId: existing.id }
  if (app.screens.length === 0 || (app.screens.length === 1 && !app.screens[0]!.rootIds.length && !app.nodes.length)) {
    if (app.screens.length === 1 && !app.screens[0]!.rootIds.length) {
      const screen = app.screens[0]!
      return {
        app: {
          ...app,
          screens: [{ ...screen, name: preferredName.slice(0, 120) }],
          homeScreenId: app.homeScreenId ?? screen.id,
        },
        screenId: screen.id,
      }
    }
  }
  const next = newScreen(app, preferredName.slice(0, 120))
  return { app: next, screenId: next.screens.at(-1)!.id }
}

function applyOp(
  app: AppV2,
  tables: readonly BuilderV2Table[],
  op: BuilderAiOp,
  createdFields: { tableId: string; fieldName: string; fieldType: string }[],
): { app: AppV2 } {
  switch (op.op) {
    case 'rename_app':
      return { app: { ...app, name: op.name.slice(0, 200) } }
    case 'add_screen': {
      const next = newScreen(app, op.name)
      if (op.makeHome) {
        return { app: { ...next, homeScreenId: next.screens.at(-1)!.id } }
      }
      return { app: next }
    }
    case 'rename_screen': {
      const screen = matchScreen(app, op.screenId, op.matchName)
      if (!screen) throw new Error('Не нашёл экран для переименования')
      return {
        app: {
          ...app,
          screens: app.screens.map(item => item.id === screen.id ? { ...item, name: op.name.slice(0, 120) } : item),
        },
      }
    }
    case 'set_home': {
      const screen = matchScreen(app, op.screenId, op.matchName) ?? app.screens.at(-1)
      if (!screen) throw new Error('Нет экрана, который можно сделать главным')
      return { app: { ...app, homeScreenId: screen.id } }
    }
    case 'add_collection': {
      const table = matchTable(tables, op.tableId, op.tableName)
      if (!table) throw new Error('Выберите таблицу для списка')
      let next = app
      let screenId = op.screenId
      if (!screenId) {
        const ensured = ensureScreen(next, op.newScreenName ?? op.screenName ?? table.name)
        next = ensured.app
        screenId = ensured.screenId
      } else if (!next.screens.some(screen => screen.id === screenId)) {
        throw new Error('Экран для списка не найден')
      }
      const result = addNode(next, screenId, 'collection', tables, null, table.id)
      const node = result.app.nodes.find(item => item.id === result.id)
      if (node?.type === 'collection') {
        const subtitleFieldId = collectionSubtitleFieldId(table, node.titleFieldId)
        if (subtitleFieldId) {
          return { app: replaceNode(result.app, { ...node, subtitleFieldId }) }
        }
      }
      return { app: result.app }
    }
    case 'add_form': {
      const table = matchTable(tables, op.tableId, op.tableName)
      if (!table) throw new Error('Выберите таблицу для формы')
      let next = app
      let screenId = op.screenId
      if (!screenId) {
        const byName = matchScreen(next, undefined, op.screenName ?? op.newScreenName)
        if (byName) screenId = byName.id
        else {
          const ensured = ensureScreen(next, op.newScreenName ?? op.screenName ?? `Запись: ${table.name}`)
          next = ensured.app
          screenId = ensured.screenId
        }
      }
      const result = addNode(next, screenId!, 'form', tables, null, table.id)
      return { app: result.app }
    }
    case 'build_starter': {
      const primary = matchTable(tables, op.primaryTableId, op.primaryTableName) ?? tables[0]
      if (!primary) throw new Error('Для стартовой раскладки нужна таблица с полями')
      if (!tables.every(table => table.fields.length)) throw new Error('У каждой таблицы должны быть поля')
      if (app.nodes.length || app.sources.length || app.workflows.length || app.screens.some(screen => screen.rootIds.length)) {
        throw new Error('Стартовую раскладку можно собрать только в пустом приложении')
      }
      // Лёгкий стартер на тех же примитивах конструктора (без тяжёлого template-пакета в тестах).
      let next: AppV2 = { ...app, screens: [], homeScreenId: null, nodes: [], sources: [], workflows: [] }
      const ordered = [primary, ...tables.filter(table => table.id !== primary.id)]
      for (const table of ordered) {
        next = newScreen(next, table.name.slice(0, 120))
        const screenId = next.screens.at(-1)!.id
        const collection = addNode(next, screenId, 'collection', tables, null, table.id)
        next = collection.app
        const node = next.nodes.find(item => item.id === collection.id)
        if (node?.type === 'collection') {
          const subtitleFieldId = collectionSubtitleFieldId(table, node.titleFieldId)
          if (subtitleFieldId) next = replaceNode(next, { ...node, subtitleFieldId })
        }
        next = addNode(next, screenId, 'form', tables, null, table.id).app
      }
      return { app: { ...next, name: app.name } }
    }
    case 'add_field': {
      const table = matchTable(tables, op.tableId, op.tableName)
      if (!table) throw new Error('Не нашёл таблицу для нового поля')
      const exists = table.fields.some(field => field.name.toLowerCase() === op.fieldName.toLowerCase())
      if (!exists) {
        createdFields.push({
          tableId: table.id,
          fieldName: op.fieldName,
          fieldType: op.fieldType ?? 'text',
        })
      }
      return { app }
    }
    case 'add_form_input': {
      const forms = app.nodes.filter(node => node.type === 'form')
      const form = (op.formId ? forms.find(node => node.id === op.formId) : undefined)
        ?? (op.screenId
          ? forms.find(node => {
            const screen = app.screens.find(item => item.id === op.screenId)
            return screen?.rootIds.includes(node.id)
          })
          : undefined)
        ?? forms[0]
      if (!form || form.type !== 'form') throw new Error('Сначала добавьте форму на экран')
      const table = tables.find(item => item.id === form.tableId)
      if (!table) throw new Error('Таблица формы не найдена')
      const field = (op.fieldId ? table.fields.find(item => item.id === op.fieldId) : undefined)
        ?? (op.fieldName
          ? table.fields.find(item => item.name.toLowerCase() === op.fieldName!.toLowerCase())
          : undefined)
        ?? table.fields.find(item => item.type === 'phone')
      if (!field) throw new Error('Не нашёл поле для формы')
      const already = app.nodes.some(node =>
        node.type === 'input' && node.fieldId === field.id && form.childIds.includes(node.id),
      )
      if (already) return { app }
      const host = app.screens.find(screen =>
        screen.rootIds.includes(form.id)
        || screen.rootIds.some(rootId => {
          const walk = (id: string): boolean => {
            if (id === form.id) return true
            const node = app.nodes.find(item => item.id === id)
            if (!node || !('childIds' in node) && node.type !== 'collection') return false
            const kids = node.type === 'collection' ? node.itemIds : node.childIds
            return kids.some(walk)
          }
          return walk(rootId)
        }),
      ) ?? app.screens[0]
      if (!host) throw new Error('Не нашёл экран формы')
      const result = addNode(app, host.id, 'input', tables, form.id, table.id, field.id)
      return { app: result.app }
    }
    default: {
      const _exhaustive: never = op
      void _exhaustive
      throw new Error('Неизвестная операция')
    }
  }
}

/** Поля создаются в БД до правок AppV2 — иначе форма не найдёт новое поле. */
export function collectBuilderAiFields(proposal: BuilderAiProposal, tables: readonly BuilderV2Table[]) {
  if (proposal.kind !== 'change') return [] as { tableId: string; fieldName: string; fieldType: string }[]
  const created: { tableId: string; fieldName: string; fieldType: string }[] = []
  for (const op of proposal.operations) {
    if (op.op !== 'add_field') continue
    const table = matchTable(tables, op.tableId, op.tableName)
    if (!table) continue
    if (table.fields.some(field => field.name.toLowerCase() === op.fieldName.toLowerCase())) continue
    created.push({ tableId: table.id, fieldName: op.fieldName, fieldType: op.fieldType ?? 'text' })
  }
  return created
}

export function applyBuilderAiProposal(
  app: AppV2,
  tables: readonly BuilderV2Table[],
  proposal: BuilderAiProposal,
): BuilderAiApplyResult {
  if (proposal.kind !== 'change') {
    return { ok: false, error: 'Это уточнение, а не изменение приложения' }
  }
  try {
    let next = app
    const createdFields: { tableId: string; fieldName: string; fieldType: string }[] = []
    for (const op of proposal.operations) {
      // add_field только регистрирует намерение — фактическое создание делает сервер
      if (op.op === 'add_field') {
        applyOp(next, tables, op, createdFields)
        continue
      }
      next = applyOp(next, tables, op, createdFields).app
    }
    const issues = validateAppV2(next, editorCatalog(next, tables))
    if (issues.length) {
      return { ok: false, error: issues[0]!.message }
    }
    return { ok: true, app: next, createdFields }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Не удалось применить предложение',
    }
  }
}
