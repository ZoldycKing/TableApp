'use client'

import { useState } from 'react'
import type { App, RoleId } from '@tableapp/schema'
import { newId } from '@tableapp/schema'
import { Button, Modal, Select, TextField } from '@/components/ui'
import { ShellIcon } from '../shell/icons'
import css from '../apps-workspace.module.css'

/**
 * Роли приложения.
 *
 * Набор ролей задаёт владелец: «Врач» и «Пациент», «Курьер» и «Диспетчер» —
 * это его слова. Правила по всему приложению ссылаются на идентификатор роли,
 * поэтому переименование ничего не ломает, а удаление — ломает, и об этом
 * здесь сказано прямо.
 *
 * Гостя в списке нет намеренно: это не роль, а отсутствие входа. Будь он
 * обычной записью, его можно было бы удалить — и публичная форма приёма
 * заявок молча перестала бы работать.
 */
export function RolesSettings({
  app,
  onChange,
}: {
  app: App
  onChange: (next: App) => void
}) {
  const [pendingRemove, setPendingRemove] = useState<{ id: RoleId; name: string; used: number } | null>(null)
  const setRoles = (roles: App['roles']) => onChange({ ...app, roles })

  /** Где роль используется: показываем перед удалением, а не после. */
  const usage = (roleId: RoleId): number => {
    const onScreens = app.screens.filter((screen) => screen.access.roles.includes(roleId)).length
    const inList = app.allowlist.filter((entry) => entry.roleId === roleId).length
    const inRules = app.rowAccessRules.filter((rule) => rule.appliesTo.includes(roleId)).length
    return onScreens + inList + inRules
  }

  const add = () =>
    setRoles([...app.roles, { id: newId('role'), name: 'Новая роль', isDefault: false }])

  const remove = (roleId: RoleId) => {
    const used = usage(roleId)
    if (used > 0) {
      const name = app.roles.find((role) => role.id === roleId)?.name ?? 'роль'
      setPendingRemove({ id: roleId, name, used })
      return
    }
    setRoles(app.roles.filter((role) => role.id !== roleId))
  }

  /** Роль по умолчанию одна: иначе непонятно, какую получит новый человек. */
  const makeDefault = (roleId: RoleId) =>
    setRoles(app.roles.map((role) => ({ ...role, isDefault: role.id === roleId })))

  return (
    <section className={css.stack} aria-label="Роли приложения">
      <div>
        <h3 className={css.rowTitle} style={{ fontSize: 15 }}>Роли приложения</h3>
        <p className={css.hint} style={{ marginTop: 6 }}>
          Роль определяет, какие разделы человек видит и что может менять.
        </p>
      </div>

      <div className={css.fields}>
        {app.roles.map((role) => (
          <div key={role.id} style={{ display: 'flex', alignItems: 'flex-end', gap: 8, minWidth: 0 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <TextField
                label="Название роли"
                aria-label={`Название роли «${role.name}»`}
                defaultValue={role.name}
                onBlur={(event) => {
                  const name = event.target.value.trim()
                  if (!name) return
                  setRoles(app.roles.map((item) => (item.id === role.id ? { ...item, name } : item)))
                }}
              />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => remove(role.id)}
              aria-label={`Удалить роль «${role.name}»`}
            >
              <ShellIcon name="close" />
            </Button>
          </div>
        ))}
      </div>

      <div>
        <Button type="button" variant="secondary" size="sm" onClick={add}>
          Добавить роль
        </Button>
      </div>

      <div className={css.stack} style={{ maxWidth: '28rem' }}>
        <Select
          label="Роль по умолчанию"
          value={app.roles.find(role => role.isDefault)?.id ?? ''}
          onValue={makeDefault}
          placeholder="Не выбрана"
          options={app.roles.map(role => ({ value: role.id, label: role.name }))}
        />
        <p className={css.hint}>При открытом входе её получают люди, которых нет в списке.</p>
      </div>
      {app.accessMode === 'public' && app.roles.every(role => !role.isDefault) ? (
        <p className={css.alert} style={{ borderColor: 'color-mix(in srgb, var(--sc-warning) 28%, transparent)', background: 'var(--sc-warning-soft)', color: 'var(--sc-warning-text)' }}>
          Роль по умолчанию не выбрана. Новым пользователям будут доступны только открытые экраны.
        </p>
      ) : null}
      <p className={css.hint}>Без входа видны только экраны с отметкой «Видно без входа».</p>

      <Modal
        title={pendingRemove ? `Удалить роль «${pendingRemove.name}»?` : 'Удалить роль?'}
        open={Boolean(pendingRemove)}
        onClose={() => setPendingRemove(null)}
        footer={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setPendingRemove(null)}>Оставить</Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => {
                if (!pendingRemove) return
                setRoles(app.roles.filter((role) => role.id !== pendingRemove.id))
                setPendingRemove(null)
              }}
            >
              Удалить
            </Button>
          </>
        }
      >
        {pendingRemove ? (
          <p className={css.hint}>
            Роль используется в {pendingRemove.used.toLocaleString('ru-RU')} настройках. После удаления те экраны и правила останутся без неё.
          </p>
        ) : null}
      </Modal>
    </section>
  )
}
