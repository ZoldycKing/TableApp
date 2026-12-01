import Link from 'next/link'
import type { DirectoryTable } from '@/lib/table-directory-data'
import { setupTableHref, type SetupStep } from '@/lib/guided-setup'
import { Button } from '@/components/ui'
import css from './apps-workspace.module.css'

export function SetupTableList({
  tables,
  appId,
  step,
  canEdit,
}: {
  tables: (Pick<DirectoryTable, 'id' | 'name'> & { description: string })[]
  appId?: string
  step: SetupStep
  canEdit: boolean
}) {
  return (
    <ul className={css.panelList} aria-label="Таблицы шага">
      {tables.map(table => (
        <li key={table.id} className={css.memberRow}>
          <div className={css.memberBody}>
            <p className={css.panelName}>{table.name}</p>
            <p className={css.memberEmail}>{table.description}</p>
          </div>
          <Button
            href={setupTableHref(table.id, appId, step, !canEdit)}
            variant="secondary"
            size="sm"
            aria-label={`${canEdit ? 'Открыть таблицу' : 'Посмотреть таблицу'} «${table.name}»`}
          >
            {canEdit ? 'Открыть таблицу' : 'Посмотреть'}
          </Button>
        </li>
      ))}
    </ul>
  )
}
