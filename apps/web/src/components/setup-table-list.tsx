import type { DirectoryTable } from '@/lib/table-directory-data'
import { setupTableHref, type SetupStep } from '@/lib/guided-setup'
import { Button } from '@/components/ui'
import css from './apps-workspace.module.css'

function rowsLabel(count: number): string {
  const mod10 = count % 10
  const mod100 = count % 100
  const word =
    mod10 === 1 && mod100 !== 11 ? 'запись'
    : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'записи'
    : 'записей'
  return `${count.toLocaleString('ru-RU')} ${word}`
}

export function SetupTableList({
  tables,
  appId,
  step,
  canEdit,
}: {
  tables: (Pick<DirectoryTable, 'id' | 'name' | 'rowCount'> & { description: string })[]
  appId?: string
  step: SetupStep
  canEdit: boolean
}) {
  return (
    <ul className={css.setupTableList} aria-label="Таблицы шага">
      {tables.map(table => {
        const importHref = `/import?table=${encodeURIComponent(table.id)}${
          appId ? `&app=${encodeURIComponent(appId)}` : ''
        }`
        return (
          <li key={table.id} className={css.setupTableCard}>
            <div className={css.setupTableCopy}>
              <p className={css.panelName}>{table.name}</p>
              <p className={css.memberEmail}>{rowsLabel(table.rowCount)}</p>
            </div>
            <div className={css.setupTableActs}>
              <Button
                href={setupTableHref(table.id, appId, step, !canEdit)}
                variant="secondary"
                size="sm"
                className={css.setupTableBtn}
                aria-label={`${canEdit ? 'Открыть таблицу' : 'Посмотреть таблицу'} «${table.name}»`}
              >
                {canEdit ? 'Открыть таблицу' : 'Посмотреть'}
              </Button>
              {canEdit && step === 'data' ? (
                <Button
                  href={importHref}
                  variant="secondary"
                  size="sm"
                  className={css.setupTableBtn}
                  aria-label={`Импорт из Excel или CSV в «${table.name}»`}
                >
                  Импорт из Excel/CSV
                </Button>
              ) : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
