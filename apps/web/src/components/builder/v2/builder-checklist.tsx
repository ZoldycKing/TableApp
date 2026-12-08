'use client'
import type { AppV2 } from '@tableapp/schema/app-v2'
import { ProtoIcon } from '../prototype/icons'
import styles from '../prototype/prototype.module.css'
import {
  audienceForScreenGroup,
  builderAudienceCaption,
  builderScreenGroup,
  groupBuilderScreens,
  type BuilderScreenGroup,
} from './screen-groups'

export function BuilderProgressSteps({
  step,
  dataDone,
  screensDone,
  publishDone,
  onData,
  onScreens,
  onPublish,
}: {
  step: 'data' | 'screens' | 'publish'
  dataDone: boolean
  screensDone: boolean
  publishDone: boolean
  onData: () => void
  onScreens: () => void
  onPublish: () => void
}) {
  const items = [
    { id: 'data' as const, label: 'Данные', done: dataDone, current: step === 'data', onClick: onData },
    { id: 'screens' as const, label: 'Экраны', done: screensDone, current: step === 'screens', onClick: onScreens },
    { id: 'publish' as const, label: 'Опубликация', done: publishDone, current: step === 'publish', onClick: onPublish },
  ]
  return (
    <nav className={styles.progressSteps} aria-label="Конструктор">
      {items.map((item, index) => (
        <button
          key={item.id}
          type="button"
          className={styles.progressStep}
          data-current={item.current || undefined}
          data-done={!item.current && item.done || undefined}
          aria-current={item.current ? 'step' : undefined}
          onClick={item.onClick}
        >
          <span className={styles.progressMark} aria-hidden>
            {!item.current && item.done ? <ProtoIcon name="check" size={12} /> : index + 1}
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  )
}

function ScreenGroupList({
  title,
  group,
  screens,
  app,
  currentId,
  canEdit,
  onChoose,
  onAdd,
}: {
  title: string
  group: BuilderScreenGroup
  screens: AppV2['screens']
  app: AppV2
  currentId?: string
  canEdit: boolean
  onChoose: (id: string) => void
  onAdd: (group: BuilderScreenGroup) => void
}) {
  return (
    <div className={styles.screenGroup} data-group={group}>
      <div className={styles.screenGroupHead}>
        <h3>{title}</h3>
        {canEdit ? (
          <button
            type="button"
            className={styles.iconButton}
            aria-label={`Добавить экран в группу «${title}»`}
            onClick={() => onAdd(group)}
          >
            <ProtoIcon name="plus" />
          </button>
        ) : null}
      </div>
      {screens.length ? (
        <div className={styles.pageList}>
          {screens.map(screen => (
            <button
              type="button"
              className={styles.treePage}
              key={screen.id}
              aria-current={currentId === screen.id ? 'true' : undefined}
              onClick={() => onChoose(screen.id)}
            >
              <ProtoIcon name={screen.icon} />
              <span>{screen.name}</span>
              {app.homeScreenId === screen.id ? (
                <span title="Стартовый экран" className={styles.homeMark}>
                  <ProtoIcon name="home" size={12} />
                </span>
              ) : null}
            </button>
          ))}
        </div>
      ) : (
        <p className={styles.help}>Пока нет экранов в этой группе.</p>
      )}
    </div>
  )
}

export function BuilderScreenGroups({
  app,
  currentId,
  canEdit,
  onChoose,
  onAdd,
}: {
  app: AppV2
  currentId?: string
  canEdit: boolean
  onChoose: (id: string) => void
  onAdd: (group: BuilderScreenGroup) => void
}) {
  const groups = groupBuilderScreens(app)
  return (
    <div className={styles.screenGroups}>
      <ScreenGroupList
        title="Команда"
        group="team"
        screens={groups.team}
        app={app}
        currentId={currentId}
        canEdit={canEdit}
        onChoose={onChoose}
        onAdd={onAdd}
      />
      <ScreenGroupList
        title="Клиенты"
        group="client"
        screens={groups.client}
        app={app}
        currentId={currentId}
        canEdit={canEdit}
        onChoose={onChoose}
        onAdd={onAdd}
      />
    </div>
  )
}

export function BuilderPreviewCaption({ app, screen }: { app: AppV2; screen?: AppV2['screens'][number] }) {
  if (!screen) return null
  const group = builderScreenGroup(screen, app)
  return (
    <p className={styles.previewAudience} data-audience={group}>
      <strong>{builderAudienceCaption(group)}</strong>
      <span aria-hidden>·</span>
      <span>{screen.name}</span>
    </p>
  )
}

export { audienceForScreenGroup, type BuilderScreenGroup }
