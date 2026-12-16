import type { BuilderAiOp, BuilderAiProposal } from '@tableapp/schema'

/** Человекочитаемые строки изменений для карточки предложения (без капс-меток). */
export function builderAiChangeLines(proposal: BuilderAiProposal): string[] {
  if (proposal.kind !== 'change') return []
  return proposal.operations.flatMap(describeOp)
}

function describeOp(op: BuilderAiOp): string[] {
  switch (op.op) {
    case 'rename_app':
      return [`~ Название приложения → «${op.name}»`]
    case 'add_screen':
      return [`+ Экран «${op.name}»`]
    case 'rename_screen':
      return [`~ Экран → «${op.name}»`]
    case 'set_home':
      return [op.matchName || op.screenId
        ? `~ Главный экран${op.matchName ? `: «${op.matchName}»` : ''}`
        : '~ Главный экран']
    case 'add_collection': {
      const lines: string[] = []
      if (op.newScreenName) lines.push(`+ Экран «${op.newScreenName}»`)
      lines.push(op.tableName
        ? `+ Список по таблице «${op.tableName}»`
        : '+ Список')
      return lines
    }
    case 'add_form':
      return ['+ Форма новой записи']
    case 'build_starter':
      return [op.primaryTableName
        ? `+ Стартовые экраны (с «${op.primaryTableName}»)`
        : '+ Стартовые экраны по таблицам']
    case 'add_field':
      return [`+ Поле «${op.fieldName}»${op.tableName ? ` в «${op.tableName}»` : ''}`]
    case 'add_form_input':
      return [op.fieldName
        ? `+ Поле «${op.fieldName}» в форме`
        : '+ Поле в форме записи']
    default: {
      const _exhaustive: never = op
      void _exhaustive
      return []
    }
  }
}
