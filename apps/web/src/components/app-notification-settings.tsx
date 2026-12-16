'use client'

import { useState, useTransition } from 'react'
import {
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_RECIPE_META,
  hoursBeforePhrase,
  type NotificationChannelsPublic,
  type NotificationDeliveryPublic,
  type NotificationRecipeKind,
  type NotificationRecipePublic,
  type NotificationSettingsPublic,
} from '@tableapp/schema'
import {
  saveNotificationChannelsAction,
  saveNotificationRecipeAction,
  setNotificationRecipeEnabledAction,
} from '@/app/notification-actions'
import { NotificationTemplateEditor } from '@/components/notification-template-editor'
import {
  Badge,
  Button,
  EmptyState,
  Modal,
  PageHeader,
  Select,
  Switch,
  TextField,
  ToastProvider,
  formatRuDate,
  useToast,
} from '@/components/ui'
import css from './app-notification-settings.module.css'

function deliveryWhen(iso: string): string {
  const date = formatRuDate(iso.slice(0, 10))
  const time = iso.slice(11, 16)
  return time ? `${date}, ${time}` : date || '—'
}

function statusTone(status: NotificationDeliveryPublic['status']): 'ok' | 'bad' | 'neutral' {
  if (status === 'sent') return 'ok'
  if (status === 'failed') return 'bad'
  return 'neutral'
}

function statusLabel(status: NotificationDeliveryPublic['status']): string {
  if (status === 'sent') return 'Отправлено'
  if (status === 'failed') return 'Ошибка'
  return 'Пропущено'
}

function channelStatusText(channels: NotificationChannelsPublic, channel: 'email' | 'telegram'): string {
  if (channel === 'email') {
    if (!channels.emailEnabled) return 'Не подключён'
    return channels.ownerEmail ? `Владелец: ${channels.ownerEmail}` : 'Подключён'
  }
  if (!channels.telegramEnabled) return 'Не подключён'
  if (!channels.telegramConfigured) return 'Нужны токен и chat id'
  return channels.telegramHint ? `Токен ••••${channels.telegramHint}` : 'Подключён'
}

function ChannelsCard({
  appId,
  channels,
  onSaved,
  defaultOpen = false,
}: {
  appId: string
  channels: NotificationChannelsPublic
  onSaved: (next: NotificationChannelsPublic) => void
  defaultOpen?: boolean
}) {
  const toast = useToast()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(defaultOpen)
  const [emailEnabled, setEmailEnabled] = useState(channels.emailEnabled)
  const [telegramEnabled, setTelegramEnabled] = useState(channels.telegramEnabled)
  const [token, setToken] = useState('')
  const [chatId, setChatId] = useState(channels.telegramChatId ?? '')

  const save = () => {
    start(async () => {
      const result = await saveNotificationChannelsAction(appId, {
        emailEnabled,
        telegramEnabled,
        telegramBotToken: token.trim() || undefined,
        telegramChatId: chatId.trim() || null,
      })
      if (!result.ok) {
        toast.push(result.error, 'bad')
        return
      }
      onSaved(result.channels)
      setToken('')
      setOpen(false)
      toast.push('Каналы сохранены', 'ok')
    })
  }

  return (
    <section className={css.card} aria-labelledby="notify-channels-title">
      <h2 className={css.cardTitle} id="notify-channels-title">Каналы</h2>
      <p className={css.cardHint}>
        Email и Telegram. SMS не используется. Токен бота хранится в защищённом виде.
      </p>
      <ul className={css.channelList}>
        {NOTIFICATION_CHANNELS.map(channel => (
          <li key={channel} className={css.channelRow}>
            <div className={css.channelHead}>
              <div className={css.channelMeta}>
                <p className={css.channelName}>{NOTIFICATION_CHANNEL_LABELS[channel]}</p>
                <p className={css.channelStatus}>{channelStatusText(channels, channel)}</p>
              </div>
              <Badge tone={
                channel === 'email'
                  ? (channels.emailEnabled ? 'ok' : 'neutral')
                  : (channels.telegramEnabled && channels.telegramConfigured ? 'ok' : 'neutral')
              }
              >
                {channel === 'email'
                  ? (channels.emailEnabled ? 'Вкл' : 'Выкл')
                  : (channels.telegramEnabled ? 'Вкл' : 'Выкл')}
              </Badge>
            </div>
          </li>
        ))}
      </ul>
      {!channels.secretsReady ? (
        <p className={css.warn} role="status">
          Сохранение токена Telegram сейчас недоступно. Email можно включить без токена.
        </p>
      ) : null}
      <div className={css.actionsEnd}>
        <Button variant="secondary" onClick={() => setOpen(true)} disabled={pending}>
          Настроить каналы
        </Button>
      </div>

      <Modal
        open={open}
        onClose={() => !pending && setOpen(false)}
        title="Каналы уведомлений"
        sheet
        footer={(
          <div className={css.actionsEnd}>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={pending}>Отмена</Button>
            <Button variant="primary" onClick={save} disabled={pending}>Сохранить</Button>
          </div>
        )}
      >
        <div className={css.form}>
          <Switch
            checked={emailEnabled}
            onChecked={setEmailEnabled}
            label="Email владельца"
            disabled={pending}
          />
          <p className={css.cardHint}>
            Письма уходят на адрес владельца пространства
            {channels.ownerEmail ? ` (${channels.ownerEmail})` : ''}.
            Для клиента используется email из записи, если он есть.
          </p>
          <Switch
            checked={telegramEnabled}
            onChecked={setTelegramEnabled}
            label="Telegram-бот"
            disabled={pending}
          />
          <TextField
            label="Токен бота"
            value={token}
            onChange={event => setToken(event.target.value)}
            type="password"
            autoComplete="off"
            placeholder={channels.telegramHint ? `••••${channels.telegramHint}` : 'Токен от BotFather'}
            disabled={pending || !channels.secretsReady}
          />
          <TextField
            label="Chat id владельца"
            value={chatId}
            onChange={event => setChatId(event.target.value)}
            autoComplete="off"
            placeholder="Например 123456789"
            disabled={pending}
          />
        </div>
      </Modal>
    </section>
  )
}

function RecipeEditModal({
  appId,
  recipe,
  open,
  onClose,
  onSaved,
}: {
  appId: string
  recipe: NotificationRecipePublic
  open: boolean
  onClose: () => void
  onSaved: (next: NotificationRecipePublic) => void
}) {
  const toast = useToast()
  const [pending, start] = useTransition()
  const meta = NOTIFICATION_RECIPE_META[recipe.kind]
  const [enabled, setEnabled] = useState(recipe.enabled)
  const [channel, setChannel] = useState(recipe.channel)
  const [hoursBefore, setHoursBefore] = useState(String(recipe.params.hoursBefore ?? 24))
  const [template, setTemplate] = useState(recipe.template)

  const save = () => {
    const hours = Number.parseInt(hoursBefore, 10)
    if (recipe.kind === 'reminder_before' && (!Number.isFinite(hours) || hours < 1 || hours > 168)) {
      toast.push('Укажите число часов от 1 до 168', 'bad')
      return
    }
    start(async () => {
      const result = await saveNotificationRecipeAction(appId, {
        kind: recipe.kind,
        enabled,
        channel,
        params: recipe.kind === 'reminder_before' ? { hoursBefore: hours } : {},
        template,
      })
      if (!result.ok) {
        toast.push(result.error, 'bad')
        return
      }
      onSaved(result.recipe)
      onClose()
      toast.push('Рецепт сохранён', 'ok')
    })
  }

  const hoursNum = Number.parseInt(hoursBefore, 10)

  return (
    <Modal
      open={open}
      onClose={() => !pending && onClose()}
      title={meta.title}
      sheet
      size="lg"
      footer={(
        <div className={css.actionsEnd}>
          <Button variant="ghost" onClick={onClose} disabled={pending}>Отмена</Button>
          <Button variant="primary" onClick={save} disabled={pending}>Сохранить</Button>
        </div>
      )}
    >
      <div className={css.form}>
        <p className={css.cardHint}>{meta.hint}</p>
        <Switch checked={enabled} onChecked={setEnabled} label="Рецепт включён" disabled={pending} />
        <Select
          label="Канал"
          value={channel}
          onValue={value => setChannel(value as typeof channel)}
          options={NOTIFICATION_CHANNELS.map(item => ({
            value: item,
            label: NOTIFICATION_CHANNEL_LABELS[item],
          }))}
          disabled={pending}
        />
        {recipe.kind === 'reminder_before' ? (
          <div className={css.hoursRow}>
            <TextField
              label="За сколько часов до записи"
              value={hoursBefore}
              onChange={event => setHoursBefore(event.target.value)}
              inputMode="numeric"
              disabled={pending}
            />
            <p className={css.hoursValue}>
              {Number.isFinite(hoursNum) ? hoursBeforePhrase(hoursNum) : '—'}
            </p>
          </div>
        ) : null}
        <NotificationTemplateEditor value={template} onChange={setTemplate} />
      </div>
    </Modal>
  )
}

function RecipesCard({
  appId,
  recipes,
  onChange,
  defaultEditKind = null,
}: {
  appId: string
  recipes: NotificationRecipePublic[]
  onChange: (next: NotificationRecipePublic[]) => void
  defaultEditKind?: NotificationRecipeKind | null
}) {
  const toast = useToast()
  const [pending, start] = useTransition()
  const [editKind, setEditKind] = useState<NotificationRecipeKind | null>(defaultEditKind)
  const editing = recipes.find(recipe => recipe.kind === editKind) ?? null

  const toggle = (recipe: NotificationRecipePublic, enabled: boolean) => {
    start(async () => {
      const result = await setNotificationRecipeEnabledAction(appId, recipe.kind, enabled)
      if (!result.ok) {
        toast.push(result.error, 'bad')
        return
      }
      onChange(recipes.map(item => (item.kind === result.recipe.kind ? result.recipe : item)))
    })
  }

  return (
    <section className={css.card} aria-labelledby="notify-recipes-title">
      <h2 className={css.cardTitle} id="notify-recipes-title">Рецепты</h2>
      <p className={css.cardHint}>
        Готовые сценарии. Включите тумблером и при необходимости поправьте текст и параметры.
      </p>
      <ul className={css.recipeList}>
        {recipes.map(recipe => {
          const meta = NOTIFICATION_RECIPE_META[recipe.kind]
          const hours = recipe.params.hoursBefore ?? 24
          return (
            <li key={recipe.kind} className={css.recipeRow}>
              <div className={css.recipeHead}>
                <div className={css.recipeMeta}>
                  <p className={css.recipeName}>{meta.title}</p>
                  <p className={css.recipeHint}>
                    {recipe.kind === 'reminder_before'
                      ? `${hoursBeforePhrase(hours)} · ${NOTIFICATION_CHANNEL_LABELS[recipe.channel]}`
                      : `${NOTIFICATION_CHANNEL_LABELS[recipe.channel]} · ${recipe.enabled ? 'Включён' : 'Выключен'}`}
                  </p>
                </div>
                <div className={css.recipeActions}>
                  <Switch
                    checked={recipe.enabled}
                    onChecked={checked => toggle(recipe, checked)}
                    label={recipe.enabled ? 'Выключить рецепт' : 'Включить рецепт'}
                    labelHidden
                    disabled={pending}
                  />
                  <Button variant="secondary" onClick={() => setEditKind(recipe.kind)} disabled={pending}>
                    Изменить
                  </Button>
                </div>
              </div>
            </li>
          )
        })}
      </ul>
      {editing ? (
        <RecipeEditModal
          key={editing.id}
          appId={appId}
          recipe={editing}
          open
          onClose={() => setEditKind(null)}
          onSaved={next => {
            onChange(recipes.map(item => (item.kind === next.kind ? next : item)))
          }}
        />
      ) : null}
    </section>
  )
}

function LogCard({ deliveries }: { deliveries: NotificationDeliveryPublic[] }) {
  return (
    <section className={css.card} aria-labelledby="notify-log-title">
      <h2 className={css.cardTitle} id="notify-log-title">Журнал отправок</h2>
      {deliveries.length === 0 ? (
        <EmptyState
          title="Пока нет отправок"
          hint="Когда рецепт сработает, здесь появится запись об успехе или ошибке."
        />
      ) : (
        <ul className={css.logList}>
          {deliveries.map(item => (
            <li key={item.id} className={css.logRow}>
              <div className={css.logMeta}>
                <Badge tone={statusTone(item.status)}>{statusLabel(item.status)}</Badge>
                <span className={css.logWhen}>{deliveryWhen(item.createdAt)}</span>
                <span className={css.logWhen}>{NOTIFICATION_CHANNEL_LABELS[item.channel]}</span>
                {item.recipientHint ? <span className={css.logWhen}>{item.recipientHint}</span> : null}
              </div>
              {item.preview ? <p className={css.logPreview}>{item.preview}</p> : null}
              {item.status === 'failed' && item.error ? (
                <p className={css.logError} role="status">{item.error}</p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AppNotificationSettingsBody({
  appId,
  initial,
  denied = false,
  defaultChannelsOpen = false,
  defaultEditKind = null,
}: {
  appId: string
  initial: NotificationSettingsPublic
  denied?: boolean
  defaultChannelsOpen?: boolean
  defaultEditKind?: NotificationRecipeKind | null
}) {
  const [channels, setChannels] = useState(initial.channels)
  const [recipes, setRecipes] = useState(initial.recipes)
  const [deliveries] = useState(initial.deliveries)

  if (denied) {
    return (
      <div className={css.denied}>
        <EmptyState
          title="Недостаточно прав"
          hint="Настройки уведомлений доступны владельцу пространства."
        />
      </div>
    )
  }

  return (
    <div className={css.panel}>
      <PageHeader
        title="Настройка уведомлений"
        subtitle="Рецепты и каналы для напоминаний, предоплаты и оплаты."
      />
      <div className={css.column}>
        <ChannelsCard
          appId={appId}
          channels={channels}
          onSaved={setChannels}
          defaultOpen={defaultChannelsOpen}
        />
        <RecipesCard
          appId={appId}
          recipes={recipes}
          onChange={setRecipes}
          defaultEditKind={defaultEditKind}
        />
        <LogCard deliveries={deliveries} />
      </div>
    </div>
  )
}

/** Экран «Настройка уведомлений»: рецепты, каналы и журнал. */
export function AppNotificationSettings(props: {
  appId: string
  initial: NotificationSettingsPublic
  denied?: boolean
  defaultChannelsOpen?: boolean
  defaultEditKind?: NotificationRecipeKind | null
}) {
  return (
    <ToastProvider>
      <AppNotificationSettingsBody {...props} />
    </ToastProvider>
  )
}
