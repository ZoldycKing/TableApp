'use client'

import Link from 'next/link'
import { useRef, useState, useTransition } from 'react'
import { changeRoleAction, inviteMemberAction, removeMemberAction, setMemberTableAccessAction } from '@/app/team-actions'
import { MEMBER_ROLES, ROLE_LABELS, type MemberRole } from '@/lib/roles'
import { Badge, Button, Modal, PageHeader, Select, TextField, ruCount } from '@/components/ui'
import { ShellIcon } from '@/components/shell/icons'
import { TableAccessDialog, type AccessTable } from './table-access-dialog'
import { tablePermission, type TableAccess } from '@/lib/table-permissions'
import css from './apps-workspace.module.css'

export type TeamRow = {
  userId: string
  email: string
  name: string | null
  role: MemberRole
  accepted: boolean
  isSelf: boolean
  tableAccess?: TableAccess | null
}

const ROLE_HINTS: Record<MemberRole, string> = {
  owner: 'Управление командой, таблицами и приложениями пространства.',
  editor: 'Изменение данных, полей и приложений. Без управления командой.',
  viewer: 'Просмотр таблиц и настроек. Без изменения данных.',
}

const ROLE_OPTIONS = MEMBER_ROLES.map(role => ({ value: role, label: ROLE_LABELS[role] }))

function memberInitials(name: string | null, email: string) {
  const source = (name?.trim() || email.split('@')[0] || '?').trim()
  const parts = source.split(/[\s._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toLocaleUpperCase('ru-RU')
  }
  return source.slice(0, 2).toLocaleUpperCase('ru-RU')
}

export function TeamManager({
  rows,
  canManage,
  tables = [],
  workspaceName,
  applications = [],
  appLinkLabel = 'Настроить экраны и доступ',
}: {
  rows: TeamRow[]
  canManage: boolean
  tables?: AccessTable[]
  workspaceName?: string
  applications?: { id: string; name: string }[]
  appLinkLabel?: string
}) {
  const soleOwner = rows.filter(row => row.role === 'owner').length === 1
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<MemberRole>('editor')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ email: string; hint: string | null } | null>(null)
  const [pending, startTransition] = useTransition()
  const [inviting, setInviting] = useState(false)
  const [editingAccess, setEditingAccess] = useState<TeamRow | 'invite' | null>(null)
  const [inviteAccess, setInviteAccess] = useState<TableAccess | null>(null)
  const [removing, setRemoving] = useState<TeamRow | null>(null)
  const [rolesOpen, setRolesOpen] = useState(false)
  // Ref mirrors staged invite access so submit cannot race a transition-deferred state update.
  const inviteAccessRef = useRef<TableAccess | null>(null)
  const stageInviteAccess = (access: TableAccess | null) => {
    inviteAccessRef.current = access
    setInviteAccess(access)
  }

  const run = (work: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null)
    startTransition(async () => {
      try {
        const result = await work()
        if (!result.ok) setError(result.error ?? 'Не удалось выполнить действие. Попробуйте ещё раз.')
      } catch {
        setError('Не удалось связаться с сервером. Проверьте соединение и повторите действие.')
      }
    })
  }

  const submitInvite = () => {
    if (pending || !email.trim()) return
    setError(null)
    setSent(null)
    const stagedAccess = inviteAccessRef.current
    startTransition(async () => {
      try {
        const result = stagedAccess && role !== 'owner'
          ? await inviteMemberAction(email, role, stagedAccess)
          : await inviteMemberAction(email, role)
        if (!result.ok) return setError(result.error)
        setSent({ email, hint: result.hint })
        setEmail('')
        stageInviteAccess(null)
      } catch {
        setError('Не удалось отправить приглашение. Проверьте соединение и повторите попытку.')
      }
    })
  }

  const confirmRemove = () => {
    if (pending || !removing) return
    const target = removing
    setRemoving(null)
    run(() => removeMemberAction(target.userId))
  }

  return (
    <main className={css.root}>
      <PageHeader
        title="Команда и доступ"
        subtitle={workspaceName ? `Участники пространства «${workspaceName}».` : 'Участники пространства.'}
        actions={canManage ? (
          <Button
            type="button"
            size="sm"
            aria-expanded={inviting}
            onClick={() => {
              setInviting(current => !current)
              setError(null)
              if (inviting) stageInviteAccess(null)
            }}
          >
            {inviting ? 'Закрыть приглашение' : 'Пригласить участника'}
          </Button>
        ) : undefined}
      />

      <section className={css.teamSection} aria-labelledby="team-members-heading">
        <div className={css.teamHead}>
          <div>
            <h2 id="team-members-heading" className={css.teamTitle}>Доступ к кабинету</h2>
            <p className={css.teamMeta}>{ruCount(rows.length, 'участник', 'участника', 'участников')}</p>
          </div>
        </div>

        {canManage && inviting ? (
          <form
            className={css.inviteForm}
            onSubmit={event => {
              event.preventDefault()
              submitInvite()
            }}
          >
            <div className={css.inviteGrid}>
              <TextField
                label="Почта участника"
                autoFocus
                type="email"
                required
                disabled={pending}
                value={email}
                onChange={event => setEmail(event.target.value)}
                autoComplete="email"
                placeholder="kolleg@company.ru"
              />
              <Select
                label="Роль в кабинете"
                value={role}
                options={ROLE_OPTIONS}
                disabled={pending}
                onValue={value => setRole(value as MemberRole)}
              />
              <Button type="submit" size="sm" loading={pending} disabled={!email.trim()}>
                Отправить приглашение
              </Button>
            </div>
            <p className={css.hint}>{ROLE_HINTS[role]}</p>
            {role !== 'owner' ? (
              <button
                type="button"
                onClick={() => setEditingAccess('invite')}
                disabled={pending}
                className={css.textLinkButton}
              >
                Таблицы: {inviteAccess ? 'выбранные' : 'все'} · Настроить
              </button>
            ) : null}
          </form>
        ) : null}

        {sent ? (
          <p role="status" className={css.noticeOk}>
            Приглашение отправлено на {sent.email}.
            {sent.hint ? <span className={css.noticeHint}>{sent.hint}</span> : null}
          </p>
        ) : null}
        {error ? <p role="alert" className={css.alert}>{error}</p> : null}

        <ul className={css.panelList} aria-label="Участники">
          {rows.map(row => {
            const canEditRow = canManage && !(soleOwner && row.role === 'owner')
            const tablesLabel = row.tableAccess == null
              ? 'Все таблицы'
              : `Таблицы · ${tables.filter(table => tablePermission(row, table.id) !== 'none').length} из ${tables.length}`
            return (
              <li key={row.userId} className={css.memberRow}>
                <span className={css.memberAvatar} aria-hidden>
                  {memberInitials(row.name, row.email)}
                </span>
                <div className={css.memberBody}>
                  <p className={css.memberName}>
                    {row.name || row.email}
                    {row.isSelf ? <span className={css.memberYou}>Вы</span> : null}
                  </p>
                  {row.name ? <p className={css.memberEmail}>{row.email}</p> : null}
                  {!row.accepted ? <p className={css.panelMeta}>Приглашение отправлено</p> : null}
                  <div className={css.memberActs}>
                    {canEditRow ? (
                      <div className={css.memberRoleSelect}>
                        <Select
                          label={`Роль: ${row.email}`}
                          labelHidden
                          value={row.role}
                          options={ROLE_OPTIONS}
                          disabled={pending}
                          onValue={value => run(() => changeRoleAction(row.userId, value))}
                        />
                      </div>
                    ) : (
                      <span className={css.memberBadge}>
                        <Badge tone="neutral">{ROLE_LABELS[row.role]}</Badge>
                      </span>
                    )}
                    {canManage && row.role !== 'owner' ? (
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={pending}
                        aria-label={`Доступ к таблицам: ${row.email}`}
                        onClick={() => setEditingAccess(row)}
                      >
                        {tablesLabel}
                      </Button>
                    ) : null}
                    {canEditRow ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={pending}
                        aria-label={`Исключить ${row.email}`}
                        onClick={() => setRemoving(row)}
                      >
                        Исключить
                      </Button>
                    ) : null}
                  </div>
                </div>
              </li>
            )
          })}
        </ul>

        {!canManage ? (
          <p className={css.teamFoot}>Приглашать участников и менять роли может владелец пространства.</p>
        ) : soleOwner ? (
          <p className={css.teamFoot}>Чтобы изменить доступ владельца, сначала назначьте ещё одного.</p>
        ) : null}
      </section>

      <details className={css.rolesDetails} open={rolesOpen} onToggle={event => setRolesOpen((event.target as HTMLDetailsElement).open)}>
        <summary className={css.rolesSummary}>
          <span className={css.rolesChevron} aria-hidden>
            <ShellIcon name="chevron" className="size-3.5" />
          </span>
          Что разрешено каждой роли
        </summary>
        <dl className={css.rolesGrid}>
          {MEMBER_ROLES.map(candidate => (
            <div key={candidate}>
              <dt className={css.rolesTerm}>{ROLE_LABELS[candidate]}</dt>
              <dd className={css.rolesDef}>{ROLE_HINTS[candidate]}</dd>
            </div>
          ))}
        </dl>
      </details>

      {canManage && editingAccess ? (
        <TableAccessDialog
          key={editingAccess === 'invite' ? 'invite' : editingAccess.userId}
          name={editingAccess === 'invite' ? email || 'Новый участник' : editingAccess.name || editingAccess.email}
          role={editingAccess === 'invite' ? role : editingAccess.role}
          tables={tables}
          initialAccess={editingAccess === 'invite' ? inviteAccess : editingAccess.tableAccess}
          saveLabel={editingAccess === 'invite' ? 'Готово' : undefined}
          onSave={async access => {
            if (editingAccess === 'invite') {
              stageInviteAccess(access)
              return { ok: true }
            }
            return setMemberTableAccessAction(editingAccess.userId, access)
          }}
          onClose={() => setEditingAccess(null)}
        />
      ) : null}

      <section className={css.teamSection} aria-labelledby="team-app-access">
        <h2 id="team-app-access" className={css.teamTitle}>Работа в приложениях</h2>
        <p className={css.hint}>
          Откройте сотруднику нужные рабочие экраны в настройках приложения. Доступ к кабинету и всем таблицам для этого не требуется.
        </p>
        {applications.length ? (
          <ul className={css.panelList}>
            {applications.map(app => (
              <li key={app.id}>
                <Link href={`/apps/${encodeURIComponent(app.id)}`} className={css.appAccessRow}>
                  <span className={css.panelName}>{app.name}</span>
                  <span className={css.appAccessAct}>
                    {appLinkLabel}
                    <ShellIcon name="arrow-right" className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className={css.teamFoot}>После подготовки приложения здесь появится переход к настройкам его доступа.</p>
        )}
      </section>

      <Modal
        title={removing ? `Исключить ${removing.email}?` : 'Исключить участника?'}
        open={Boolean(removing)}
        onClose={() => { if (!pending) setRemoving(null) }}
        footer={(
          <>
            <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => setRemoving(null)}>
              Оставить
            </Button>
            <Button type="button" variant="danger" size="sm" loading={pending} onClick={confirmRemove}>
              Исключить
            </Button>
          </>
        )}
      >
        <p className={css.hint}>Участник потеряет доступ к кабинету пространства. Доступ к приложениям настраивается отдельно.</p>
      </Modal>
    </main>
  )
}
